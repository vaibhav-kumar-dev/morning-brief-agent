/** npm start: the made-up company, no key needed. npm start -- --folder ./my-day --owner "Your Name": your own files with Claude. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import Anthropic from "@anthropic-ai/sdk";

import { fillFiles, isoDay } from "./demo.js";
import { readFolder } from "./folder.js";
import { Outbox } from "./outbox.js";
import { recordedClient } from "./recorded.js";
import { writeEdition } from "./run.js";
import { renderSheet } from "./sheet.js";
import { readSources } from "./sources.js";

const { values } = parseArgs({ options: { folder: { type: "string" }, owner: { type: "string" }, out: { type: "string", default: "brief.html" }, ask: { type: "boolean", default: true } }, allowNegative: true });
const today = new Date();
const demo = !values.folder;
if (!demo && !process.env.ANTHROPIC_API_KEY) {
  console.error("Set ANTHROPIC_API_KEY to use your own files. Without --folder you see the made-up company, which needs no key.");
  process.exit(1);
}
const files = demo ? fillFiles(readFolder(new URL("../demo", import.meta.url).pathname), today) : readFolder(values.folder!);
const sources = readSources(files, isoDay(today), values.owner ?? (demo ? "Ines Okafor" : "the owner"));

mkdirSync("outbox", { recursive: true });
// Change this one function to really send, for example with your mail server.
const outbox = new Outbox((letter) => writeFileSync(`outbox/${letter.id}.eml`, `To: ${letter.name} <${letter.to}>\nSubject: ${letter.subject}\nContent-Type: text/plain; charset=utf-8\n\n${letter.text}\n`));
const team = { client: demo ? recordedClient() : new Anthropic(), helper: process.env.HELPER_MODEL ?? "claude-haiku-5-5", lead: process.env.LEAD_MODEL ?? "claude-sonnet-5-6" };

if (demo) console.log("This is the made-up company. What the agents decide was recorded, everything else runs for real.\n");
const edition = await writeEdition(team, sources, outbox, null, (step) => console.log(`${step.agent.padEnd(9)} ${step.tool} ${JSON.stringify(step.input).slice(0, 80)}${step.problem ? `  (${step.problem})` : ""}`));

const save = () => {
  const css = readFileSync(new URL("./sheet.css", import.meta.url), "utf8");
  writeFileSync(values.out, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Your day</title><style>body{margin:0 auto;max-width:1000px;padding:20px;background:#dcdcd8}${css}</style>${renderSheet({ ...edition, letters: outbox.all() })}`);
};
save();
console.log(`\n${edition.page.firstLine}\nThe page is in ${values.out}.\n`);

if (values.ask && process.stdin.isTTY) {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  for (const letter of outbox.all()) {
    console.log(`To ${letter.name}: ${letter.subject}\n\n${letter.text}\n`);
    let text = letter.text;
    for (let gap = /\[[^\]]+\]/.exec(text); gap; gap = /\[[^\]]+\]/.exec(text)) text = text.replace(gap[0], await ask.question(`${gap[0]} `));
    if (/^y/i.test(await ask.question("Send it? y or n: "))) await outbox.approve(letter.id, text);
    else outbox.refuse(letter.id);
    console.log("");
  }
  ask.close();
  save();
}
