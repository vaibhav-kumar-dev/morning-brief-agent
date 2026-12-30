import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import type { Step } from "../src/agent.js";
import { buildPage, findProblems, madeUp } from "../src/checks.js";
import { arrive, fillFiles, type Change } from "../src/demo.js";
import { readFolder } from "../src/folder.js";
import { Outbox, type Letter } from "../src/outbox.js";
import { recordedClient } from "../src/recorded.js";
import { writeEdition } from "../src/run.js";
import { parseCalendar, parseMail, readSources } from "../src/sources.js";
import type { Brief, Team } from "../src/team.js";

const day = new Date(2026, 11, 31);
const demo = new URL("../demo", import.meta.url).pathname;
const files = fillFiles(readFolder(demo), day);
const change = (name: string) => JSON.parse(readFileSync(`${demo}/changes/${name}.json`, "utf8")) as Change;
const sources = readSources(files, "2026-12-31", "Ines Okafor");
const team = (news = 0): Team => ({ client: recordedClient(() => news), helper: "claude-haiku-5-5", lead: "claude-sonnet-5-6" });
const good: Brief = { first_line: "A calm morning with one risk.", schedule: sources.events.filter((e) => e.day === "2026-12-31").map((e) => ({ event: e.id, note: "" })), answers: [], pay_today: [{ bill: "b2", note: "Due today" }, { bill: "b3", note: "Late" }], hold: [], can_wait: [], tomorrow: "The van goes to the garage first." };

test("reads mails, calendar and bills", () => {
  assert.equal(sources.mails.length, 10);
  assert.deepEqual([sources.mails[0]!.name, sources.mails[0]!.address], ["Dana Harrow", "dana.harrow@example.com"]);
  assert.equal(sources.events.length, 7);
  assert.deepEqual(sources.events[0], { id: "e1", day: "2026-12-31", start: "08:30", end: "09:30", what: "New panel, Karin Lindqvist", where: "Birch Road 14" });
  assert.equal(sources.bills[0]!.amount, 1240);
  assert.equal(parseMail("x", "From: a@b.example\nSubject: Long\n line\n\nHi").subject, "Long line");
  const real = parseMail("x", 'From: =?UTF-8?Q?J=C3=B6rg_M=C3=BCller?= <j@example.com>\r\nSubject: =?utf-8?B?QW5nZWJvdCBmw7xyIE1vbnRhZw==?=\r\nContent-Type: multipart/alternative; boundary="b1"\r\n\r\n--b1\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nSch=C3=B6nen Tag, a line that goes=\r\n on.\r\n--b1\r\nContent-Type: text/html\r\n\r\n<p>no</p>\r\n--b1--\r\n');
  assert.deepEqual([real.name, real.address, real.subject, real.text], ["Jörg Müller", "j@example.com", "Angebot für Montag", "Schönen Tag, a line that goes on."]);
  assert.equal(parseMail("x", "From: a@b.example\nContent-Type: text/html\n\n<style>p{}</style><p>Hi &amp; bye</p>").text, "Hi & bye");
  assert.deepEqual(parseCalendar("BEGIN:VEVENT\nUID:1\nDTSTART;TZID=Europe/Berlin:20270104T091500\nDTEND;TZID=Europe/Berlin:20270104T100000\nSUMMARY:A very long\n  title\nEND:VEVENT"), [{ id: "1", day: "2027-01-04", start: "09:15", end: "10:00", what: "A very long title", where: "" }]);
});

test("finds overlaps, a changed account, a double bill and a late one without any model", () => {
  const kinds = findProblems(sources).map((f) => (f.kind === "clash" ? `clash ${f.events}` : `${f.kind} ${f.bill}`));
  assert.deepEqual(kinds, ["clash e2,e3", "account b1", "late b3", "twice b6"]);
});

test("writes the first page: helpers use their tools, the lead puts it together", async () => {
  const steps: Step[] = [];
  const edition = await writeEdition(team(), sources, new Outbox(() => undefined), null, (s) => void steps.push(s));
  assert.deepEqual([...new Set(steps.map((s) => s.agent))].sort(), ["Calendar", "Inbox", "Lead", "Money"]);
  assert.equal(steps.filter((s) => s.problem).length, 0);
  assert.deepEqual(edition.page.fixes, []);
  assert.deepEqual(edition.page.schedule.map((r) => r.event.id), ["e1", "e2", "e3", "e4", "e5"]);
  assert.match(edition.page.schedule[2]!.clash, /City inspection/);
  assert.deepEqual(edition.page.pay.map((p) => p.bill.id), ["b2", "b3"]);
  assert.deepEqual(edition.page.hold.map((p) => p.bill.id), ["b1", "b6"]);
  assert.equal(edition.letters.length, 3);
});

test("nothing leaves without a yes, and a gap has to be filled first", async () => {
  const gone: Letter[] = [];
  const outbox = new Outbox((l) => void gone.push(l));
  await writeEdition(team(), sources, outbox, null);
  assert.equal(gone.length, 0);
  const dana = outbox.all().find((l) => l.mail === "09-harrow")!;
  await assert.rejects(outbox.approve(dana.id, dana.text), /Fill the gap \[black or white\]/);
  await outbox.approve(dana.id, dana.text.replace("[black or white]", "black"));
  await assert.rejects(outbox.approve(dana.id, "again"), /not waiting/);
  outbox.refuse("01-paolo");
  assert.deepEqual(gone.map((l) => [l.to, l.subject]), [["dana.harrow@example.com", "Re: Which sockets did we agree on?"]]);
});

test("news in the morning give a new edition with stars on what changed", async () => {
  const outbox = new Outbox(() => undefined);
  const first = await writeEdition(team(0), sources, outbox, null);
  await outbox.approve("01-paolo", outbox.all().find((l) => l.id === "01-paolo")!.text);
  const one = arrive(files, change("1-inspection"), day);
  const second = await writeEdition(team(1), readSources(one, "2026-12-31", "Ines Okafor"), outbox, first);
  assert.equal(second.revision, 1);
  assert.ok(second.changed.has("event:e2") && second.changed.has("first") && !second.changed.has("event:e1"));
  assert.deepEqual(second.page.schedule.map((r) => r.event.id), ["e1", "e3", "e4", "e5"]);
  assert.match(second.page.tomorrow.events.find((r) => r.event.id === "e2")!.clash, /Kitchen wiring/);
  const two = arrive(one, change("2-school"), day);
  const third = await writeEdition(team(2), readSources(two, "2026-12-31", "Ines Okafor"), outbox, second);
  assert.deepEqual(third.page.schedule.map((r) => r.event.id), ["e1", "e3", "e5", "e4"]);
  const paolo = outbox.all().filter((l) => l.mail === "01-paolo");
  assert.deepEqual(paolo.map((l) => l.state), ["sent", "waiting"]);
  assert.match(paolo[1]!.text, /take that back/);
  assert.deepEqual(third.page.fixes, []);
});

test("a page that pays a changed account or invents numbers is put right", () => {
  const page = buildPage({ ...good, first_line: "Be at the café at 4:45 pm.", schedule: [{ event: "e1", note: "It costs $900" }, { event: "e99", note: "" }], answers: [{ mail: "01-paolo", what: "New time", draft: "3:20 pm is fine." }, { mail: "77", what: "Nobody", draft: "Hi" }], pay_today: [{ bill: "b1", note: "Pay it" }, { bill: "b2", note: "Due today" }] }, sources, findProblems(sources));
  assert.equal(page.firstLine, "A normal day.");
  assert.equal(page.schedule.length, 5);
  assert.equal(page.schedule[0]!.note, "");
  assert.equal(page.answers.length, 0);
  assert.deepEqual(page.pay.map((p) => p.bill.id), ["b2", "b3"]);
  assert.match(page.hold[0]!.note, /New bank account.*Call them/);
  const why = page.fixes.map((f) => `${f.what} ${f.why}`).join("\n");
  for (const part of [/4:45 pm/, /\$900/, /e99.*does not exist/, /3:20 pm/, /no such mail/, /on the list to pay/, /City inspection.*missing/, /due and was missing/]) assert.match(why, part);
});

test("knows which times and amounts are real", () => {
  assert.deepEqual(madeUp("See you at 8:30, then 2 pm and 14:00. The rent is $1,150.", sources), []);
  assert.deepEqual(madeUp("See you at 8:45 or 6 pm for $1,151.", sources), ["8:45", "6 pm", "$1,151"]);
});

test("a tool that does not exist, or a wrong form, is answered and not run", async () => {
  let turn = 0;
  const reply = (content: unknown) => ({ id: "m", type: "message", role: "assistant", model: "x", content, stop_reason: "tool_use", stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } });
  const seen: string[] = [];
  const { work } = await import("../src/agent.js");
  const z = await import("zod");
  const client = { messages: { create: async ({ messages }: { messages: { content: unknown }[] }) => (seen.push(JSON.stringify(messages.at(-1)!.content)), reply([[{ type: "tool_use", id: "1", name: "send_mail", input: { to: "x" } }], [{ type: "tool_use", id: "2", name: "report", input: { n: "three" } }], [{ type: "text", text: "Done." }], [{ type: "tool_use", id: "3", name: "report", input: { n: 3 } }]][turn++])) } } as never;
  const result = await work({ client, model: "x", agent: "Test", job: "", task: "Go", tools: [], report: { name: "report", description: "", form: z.object({ n: z.number() }) } });
  assert.deepEqual(result, { n: 3 });
  assert.match(seen[1]!, /There is no tool called send_mail/);
  assert.match(seen[2]!, /does not fit the form/);
  assert.match(seen[3]!, /Hand in your work with report/);
});
