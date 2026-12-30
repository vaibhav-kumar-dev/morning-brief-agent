/** The page as a call sheet. Used by the live page, and by the command line for brief.html. */
import type { Edition } from "./run.js";

/** Film crews print every new version of the day on the next colour, so that nobody works from an old one. */
export const PAPERS = [
  ["White", "#ffffff"],
  ["Blue", "#bfe0f4"],
  ["Pink", "#f9c9d6"],
  ["Yellow", "#fbea9b"],
  ["Green", "#c3e6bd"],
  ["Goldenrod", "#f4c95d"],
] as const;
export const paper = (revision: number) => PAPERS[revision % PAPERS.length]!;

const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const clock = (t: string) => {
  const [h = 0, m = 0] = t.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}<small>${h < 12 ? "am" : "pm"}</small>`;
};

export function renderSheet({ page, letters, revision, changed }: Edition, options: { buttons?: boolean } = {}): string {
  const star = (key: string) => (changed.has(key) ? '<b class="star" title="Changed since the last version">*</b>' : "");
  const date = new Date(`${page.today}T12:00:00`);
  const first = page.schedule[0];
  const row = (e: Edition["page"]["schedule"][number]) =>
    `<tr class="${e.clash ? "clash" : ""}"><th scope="row">${star(`event:${e.event.id}`)}${clock(e.event.start)}</th><td><b>${esc(e.event.what)}</b>${e.clash ? `<em>${esc(e.clash)}</em>` : ""}${e.note ? `<span>${esc(e.note)}</span>` : ""}</td><td>${esc(e.event.where)}</td><td>${clock(e.event.end)}</td></tr>`;
  const bill = (m: Edition["page"]["pay"][number]) => `<tr><td>${star(`bill:${m.bill.id}`)}<b>${esc(m.bill.vendor)}</b> <i>${esc(m.bill.number)}</i><span>${esc(m.note)}</span></td><td class="sum">${money(m.bill.amount)}</td></tr>`;
  const letter = (l: Edition["letters"][number]) => {
    const what = page.answers.find((a) => a.mail.id === l.mail)?.what ?? "";
    const gap = /\[[^\]]+\]/.test(l.text);
    const body =
      l.state !== "waiting"
        ? `<p class="text">${esc(l.text).replaceAll("\n", "<br>")}</p><p class="state">${l.state === "sent" ? "Sent, you said yes" : "Not sent, you said no"}</p>`
        : options.buttons
          ? `<textarea rows="${l.text.split("\n").length + 1}" aria-label="Reply to ${esc(l.name)}" spellcheck="false">${esc(l.text)}</textarea><p class="row"><button type="button" data-send="${esc(l.id)}">Send it</button><button type="button" class="quiet" data-no="${esc(l.id)}">Don't send</button>${gap ? '<span class="gap">Fill the gap in the brackets first</span>' : ""}</p>`
          : `<p class="text">${esc(l.text).replaceAll("\n", "<br>")}</p><p class="state">Waits for your yes</p>`;
    return `<li class="${l.state}"><h4>${l.state === "waiting" ? star(`mail:${l.mail}`) : ""}${esc(l.name)}</h4><p class="what">${esc(what)}</p>${body}</li>`;
  };
  return `<article class="sheet" style="--paper:${paper(revision)[1]}">
  <header>
    <p>${esc(page.owner)}<br>${date.toLocaleDateString("en-US", { weekday: "long" })}, ${date.toLocaleDateString("en-US", { month: "long", day: "numeric" })}</p>
    <div class="call"><span>First call</span><strong>${first ? clock(first.event.start) : "none"}</strong><span>${first ? esc(first.event.where) : ""}</span></div>
    <p class="right">${paper(revision)[0]} paper<br>${revision ? `Revision ${revision}, changes have a *` : "First version of the day"}</p>
  </header>
  <p class="first">${star("first")}${esc(page.firstLine)}</p>
  <table class="day"><thead><tr><th>Start</th><th>What</th><th>Where</th><th>End</th></tr></thead><tbody>${page.schedule.map(row).join("")}</tbody></table>
  <div class="two">
    <section><h3>Pay today</h3><table>${page.pay.map(bill).join("") || "<tr><td>Nothing</td></tr>"}</table></section>
    <section class="hold"><h3>Do not pay yet</h3><table>${page.hold.map(bill).join("") || "<tr><td>Nothing</td></tr>"}</table></section>
  </div>
  <section class="replies"><h3>Answer today</h3><ul>${letters.map(letter).join("") || "<li>Nobody is waiting for you.</li>"}</ul></section>
  <div class="two">
    <section><h3>Can wait</h3><ul class="plain">${page.canWait.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></section>
    <section><h3>Tomorrow</h3><table>${page.tomorrow.events.map((e) => `<tr><td>${star(`event:${e.event.id}`)}${clock(e.event.start)}</td><td><b>${esc(e.event.what)}</b>${e.clash ? `<em>${esc(e.clash)}</em>` : ""}</td></tr>`).join("")}</table><p>${star("tomorrow")}${esc(page.tomorrow.line)}</p></section>
  </div>${page.fixes.length ? `<section class="fixes"><h3>Put right by the program</h3><ul class="plain">${page.fixes.map((f) => `<li><b>${esc(f.what)}</b> ${esc(f.why)}</li>`).join("")}</ul></section>` : ""}
</article>`;
}
