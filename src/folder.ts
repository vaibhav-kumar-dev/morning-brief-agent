import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { Files } from "./sources.js";

/** inbox/*.eml, calendar.ics, bills.csv and paid-before.csv. A missing file is an empty source. */
export function readFolder(folder: string): Files {
  const read = (name: string, empty: string) => (existsSync(join(folder, name)) ? readFileSync(join(folder, name), "utf8") : empty);
  const inbox = join(folder, "inbox");
  const mails = existsSync(inbox) ? readdirSync(inbox).filter((f) => f.endsWith(".eml")) : [];
  return { mails: Object.fromEntries(mails.map((f) => [f, readFileSync(join(inbox, f), "utf8")])), calendar: read("calendar.ics", ""), bills: read("bills.csv", "id,vendor,number,amount,due,account"), paidBefore: read("paid-before.csv", "vendor,account,times") };
}
