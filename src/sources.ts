/** Reads the three sources from files that every program can export: mails as .eml, a calendar as .ics, bills as .csv. */
export type Mail = { id: string; from: string; name: string; address: string; subject: string; received: string; text: string };
export type Event = { id: string; day: string; start: string; end: string; what: string; where: string };
export type Bill = { id: string; vendor: string; number: string; amount: number; due: string; account: string };
export type Vendor = { vendor: string; account: string; times: number };
export type Sources = { today: string; owner: string; mails: Mail[]; events: Event[]; bills: Bill[]; vendors: Vendor[] };

const decode = (binary: string, charset = "utf-8") => {
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  try {
    return new TextDecoder(charset.toLowerCase()).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
};
const quoted = (text: string) => text.replace(/=\n/g, "").replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
const inHeader = (text: string) =>
  text.replace(/\?=\s+=\?/g, "?==?").replace(/=\?([^?]+)\?([bq])\?([^?]*)\?=/gi, (_, charset: string, kind: string, part: string) => decode(kind.toLowerCase() === "b" ? atob(part) : quoted(part.replaceAll("_", " ")), charset));

function split(raw: string) {
  const at = raw.indexOf("\n\n");
  const head = at < 0 ? raw : raw.slice(0, at);
  const field = (name: string) => new RegExp(`^${name}:[ \\t]*(.*(?:\\n[ \\t].+)*)`, "im").exec(head)?.[1]?.replace(/\n\s+/g, " ").trim() ?? "";
  return { field, body: at < 0 ? "" : raw.slice(at + 2) };
}

/** The plain text of a mail, also from inside a mail with several parts. */
function plainText(raw: string): string {
  const { field, body } = split(raw);
  const type = field("Content-Type") || "text/plain";
  const boundary = /boundary="?([^";]+)"?/i.exec(type)?.[1];
  if (boundary) {
    const parts = body.split(`--${boundary}`).slice(1, -1).map((p) => p.replace(/^\n/, ""));
    const plain = parts.find((p) => /^content-type:\s*text\/plain/im.test(p.split("\n\n")[0]!)) ?? parts.find((p) => /^content-type:\s*multipart\//im.test(p.split("\n\n")[0]!)) ?? parts[0];
    return plain ? plainText(plain) : "";
  }
  const charset = /charset="?([^";\s]+)"?/i.exec(type)?.[1];
  const packed = field("Content-Transfer-Encoding").toLowerCase();
  const text = packed === "base64" ? decode(atob(body.replace(/\s/g, "")), charset) : packed === "quoted-printable" ? decode(quoted(body), charset) : body;
  return (/text\/html/i.test(type) ? text.replace(/<(style|script)[\s\S]*?<\/\1>/gi, "").replace(/<br\s*\/?>|<\/p>/gi, "\n").replace(/<[^>]+>/g, "").replaceAll("&nbsp;", " ").replaceAll("&amp;", "&") : text).trim();
}

export function parseMail(id: string, source: string): Mail {
  const raw = source.replaceAll("\r\n", "\n");
  const { field } = split(raw);
  const from = inHeader(field("From"));
  const [, name = "", address = ""] = /^"?([^"<]*?)"?\s*<([^>]+)>$/.exec(from) ?? [];
  return { id, from, name: name || from, address: address || from, subject: inHeader(field("Subject")), received: field("Date"), text: plainText(raw) };
}

export function parseCalendar(raw: string): Event[] {
  const lines = raw.replaceAll("\r\n", "\n").replace(/\n[ \t]/g, "").split("\n");
  const events: Event[] = [];
  let open: Record<string, string> | null = null;
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") open = {};
    else if (line === "END:VEVENT" && open) {
      const time = (v = "") => `${v.slice(-6, -4)}:${v.slice(-4, -2)}`;
      const day = (v = "") => (v.includes("-") ? v.slice(0, 10) : `${v.slice(0, 4)}-${v.slice(4, 6)}-${v.slice(6, 8)}`);
      const plain = (v = "") => v.replace(/\\([,;\\])/g, "$1").replaceAll("\\n", " ");
      events.push({ id: open.UID ?? `event-${events.length + 1}`, day: day(open.DTSTART), start: time(open.DTSTART?.replace(/Z$/, "")), end: time((open.DTEND ?? open.DTSTART)?.replace(/Z$/, "")), what: plain(open.SUMMARY), where: plain(open.LOCATION) });
      open = null;
    } else if (open) {
      const at = line.indexOf(":");
      if (at > 0) open[line.slice(0, at).split(";")[0]!] = line.slice(at + 1);
    }
  }
  return events.sort((a, b) => `${a.day}${a.start}`.localeCompare(`${b.day}${b.start}`));
}

export function parseCsv(raw: string): Record<string, string>[] {
  const [head, ...rows] = raw.trim().split(/\r?\n/).map((line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1]!.replace(/^"|"$/g, "").replaceAll('""', '"')));
  return rows.map((row) => Object.fromEntries(head!.filter(Boolean).map((name, i) => [name, row[i] ?? ""])));
}

export type Files = { mails: Record<string, string>; calendar: string; bills: string; paidBefore: string };

export function readSources(files: Files, today: string, owner: string): Sources {
  return {
    today,
    owner,
    mails: Object.entries(files.mails).map(([file, raw]) => parseMail(file.replace(/\.eml$/, ""), raw)).sort((a, b) => b.received.localeCompare(a.received)),
    events: parseCalendar(files.calendar),
    bills: parseCsv(files.bills).map((b) => ({ id: b.id!, vendor: b.vendor!, number: b.number!, amount: Number(b.amount), due: b.due!, account: b.account! })),
    vendors: parseCsv(files.paidBefore).map((v) => ({ vendor: v.vendor!, account: v.account!, times: Number(v.times) })),
  };
}
