import "@fontsource-variable/sofia-sans/index.css";
import "@fontsource-variable/sofia-sans-extra-condensed/index.css";

import bills from "../demo/bills.csv?raw";
import calendar from "../demo/calendar.ics?raw";
import first from "../demo/changes/1-inspection.json" with { type: "json" };
import second from "../demo/changes/2-school.json" with { type: "json" };
import paidBefore from "../demo/paid-before.csv?raw";
import type { Step } from "../src/agent.js";
import { arrive, fillFiles, isoDay, type Change } from "../src/demo.js";
import { Outbox } from "../src/outbox.js";
import { recordedClient } from "../src/recorded.js";
import { writeEdition, type Edition } from "../src/run.js";
import { paper, renderSheet } from "../src/sheet.js";
import { readSources, type Files } from "../src/sources.js";

const $ = (id: string) => document.getElementById(id)!;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, still.matches ? 0 : ms));
const mails = Object.fromEntries(Object.entries(import.meta.glob<string>("../demo/inbox/*.eml", { eager: true, query: "?raw", import: "default" })).map(([path, raw]) => [path.split("/").pop()!, raw]));
const CHANGES = [first, second] as Change[];
const today = new Date();

let files: Files;
let news = 0;
let outbox: Outbox;
let edition: Edition | null = null;
let run = 0;

// ---- The crew ----

const AGENTS = ["Inbox", "Calendar", "Money", "Lead"];
const WORDS: Record<string, (input: Record<string, unknown>, count: number) => string> = {
  list_mails: () => "Looks through the mails",
  read_mail: (_, n) => `Reads ${n} ${n === 1 ? "mail" : "mails"}`,
  report_inbox: (i) => `${(i.answer_today as unknown[]).length} need an answer, ${(i.suspicious as unknown[]).length} look wrong`,
  list_events: (i) => `Looks at ${i.day}`,
  report_calendar: (i) => ((i.clashes as unknown[]).length ? `${(i.clashes as unknown[]).length} overlap` : "Everything fits"),
  list_bills: () => "Lists the bills",
  paid_before: (_, n) => `Checks ${n} ${n === 1 ? "account" : "accounts"}`,
  report_money: (i) => `${(i.pay_today as unknown[]).length} to pay, ${(i.hold as unknown[]).length} to hold`,
  write_brief: () => "The page is ready",
};
function crew() {
  $("crew").replaceChildren(
    ...AGENTS.map((name) => {
      const box = document.createElement("div");
      box.className = "agent";
      box.dataset.agent = name;
      box.innerHTML = `<b>${name}</b><span class="now">${name === "Lead" ? "Waits for the other three" : "Starts"}</span>`;
      return box;
    }),
  );
  const counts = new Map<string, number>();
  return (step: Step) => {
    const box = document.querySelector<HTMLElement>(`[data-agent="${step.agent}"]`)!;
    const n = (counts.get(step.tool) ?? 0) + 1;
    counts.set(step.tool, n);
    const done = /^(report|write)_/.test(step.tool);
    box.classList.toggle("busy", !done);
    box.classList.toggle("done", done);
    box.querySelector(".now")!.textContent = WORDS[step.tool]?.(step.input as Record<string, unknown>, n) ?? step.tool;
    if (AGENTS.slice(0, 3).every((a) => document.querySelector(`[data-agent="${a}"]`)!.classList.contains("done"))) {
      const lead = document.querySelector<HTMLElement>('[data-agent="Lead"]')!;
      if (!lead.classList.contains("done")) {
        lead.classList.add("busy");
        lead.querySelector(".now")!.textContent = "Compares the three reports";
      }
    }
  };
}

// ---- The page ----

function draw(fresh: boolean) {
  if (!edition) return;
  const table = $("sheet");
  table.innerHTML = Array.from({ length: edition.revision }, (_, i) => `<div class="stack" style="background:${paper(i)[1]};transform:translate(${(edition!.revision - i) * 9}px,${(edition!.revision - i) * 9}px)"></div>`).join("") + renderSheet({ ...edition, letters: outbox.all() }, { buttons: true });
  table.classList.toggle("fresh", fresh);
}
async function write() {
  const mine = ++run;
  $("sheet").classList.add("writing");
  if (!edition) $("sheet").innerHTML = '<div class="empty">The crew is reading</div>';
  buttons(true);
  const onStep = crew();
  const team = { client: recordedClient(() => news, () => wait(650 + Math.random() * 500)), helper: "claude-haiku-5-5", lead: "claude-sonnet-5-6" };
  const next = await writeEdition(team, readSources(files, isoDay(today), "Ines Okafor"), outbox, edition, async (step) => {
    if (mine !== run) return;
    onStep(step);
    await wait(step.tool === "read_mail" || step.tool === "paid_before" ? 130 : 60);
  });
  if (mine !== run) return;
  edition = next;
  $("sheet").classList.remove("writing");
  draw(true);
  buttons(false);
  document.body.dataset.ready = String(edition.revision);
}

function buttons(busy: boolean) {
  const list = CHANGES.map((change, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.innerHTML = `<b>${change.at.replace(/^0/, "")}</b><span>${change.what}</span>`;
    b.disabled = busy || i !== news;
    if (i < news) {
      b.className = "done";
      b.style.setProperty("--next", paper(i + 1)[1]);
    }
    b.addEventListener("click", () => {
      files = arrive(files, change, today);
      news = i + 1;
      void write();
      if (innerWidth < 1180) $("crew").scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
    });
    return b;
  });
  if (news === CHANGES.length) {
    const again = document.createElement("button");
    again.type = "button";
    again.innerHTML = "<b>Again</b><span>Start the morning from the beginning</span>";
    again.disabled = busy;
    again.addEventListener("click", start);
    list.push(again);
  }
  $("news").replaceChildren(...list);
}

$("sheet").addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-send],[data-no]");
  if (!button) return;
  const box = button.closest("li")!;
  if (button.dataset.no) outbox.refuse(button.dataset.no);
  else {
    const field = box.querySelector("textarea")!;
    try {
      await outbox.approve(button.dataset.send!, field.value);
    } catch (error) {
      let note = box.querySelector<HTMLElement>(".gap");
      if (!note) box.querySelector(".row")!.append((note = Object.assign(document.createElement("span"), { className: "gap" })));
      note.textContent = (error as Error).message;
      note.classList.add("loud");
      const at = field.value.indexOf("[");
      field.focus();
      field.setSelectionRange(at, field.value.indexOf("]") + 1);
      return;
    }
  }
  // Other replies that are being edited keep their text.
  const texts = new Map([...document.querySelectorAll<HTMLElement>("#sheet [data-send]")].map((b) => [b.dataset.send!, b.closest("li")!.querySelector("textarea")!.value]));
  draw(false);
  for (const [id, text] of texts) {
    const field = document.querySelector(`#sheet [data-send="${CSS.escape(id)}"]`)?.closest("li")?.querySelector("textarea");
    if (field) field.value = text;
  }
});

function start() {
  files = fillFiles({ mails, calendar, bills, paidBefore }, today);
  news = 0;
  edition = null;
  outbox = new Outbox(() => undefined);
  void write();
}
start();
