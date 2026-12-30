/**
 * Answers for the demo company, written in advance, so that everything runs without an API key.
 * They go through the real Anthropic client, the real tools and the real checks. Only the thinking is recorded.
 */
import Anthropic from "@anthropic-ai/sdk";

type Block = { name: string; input: unknown };
const call = (name: string, input: unknown = {}): Block => ({ name, input });

const PAOLO = "Good morning Paolo,\n\n1 pm works. See you then at the café.\n\nInes";
const PAOLO_LATER = "Good morning Paolo,\n\n1 pm does not work for me today, my son's school closes early. Can we keep 2 pm? I can start in the front room while the plumber works.\n\nInes";
const PAOLO_BACK = "Hello Paolo,\n\nI have to take that back, sorry. My son's school closes early, so 1 pm does not work any more. Can we keep 2 pm? I can start in the front room while the plumber works.\n\nInes";

/** news: how many of the two changes of the morning have arrived. */
function script(report: string, turn: number, news: number, seen: string): Block[] {
  if (report === "report_inbox") {
    if (turn === 0) return [call("list_mails")];
    if (turn === 1) return ["01-paolo", "02-lindqvist", "03-voltec", "04-city", "07-apprentice", "08-support", "09-harrow", ...(news > 0 ? ["11-inspector"] : []), ...(news > 1 ? ["12-school"] : [])].map((mail) => call("read_mail", { mail }));
    return [
      call(report, {
        answer_today: [
          { mail: "02-lindqvist", what: "Asks if 8:30 is still right", draft: "Good morning Ms Lindqvist,\n\nyes, I will be there at 8:30. The new panel takes about an hour, so you can leave the house in time.\n\nInes Okafor" },
          { mail: "01-paolo", what: "Wants the quote at 1 pm instead of 2 pm", draft: PAOLO },
          { mail: "09-harrow", what: "Asks which sockets you agreed on, her husband orders tonight", draft: "Hi Dana,\n\nwe agreed on [black or white] sockets for the kitchen. See you tomorrow.\n\nInes" },
          ...(news > 0 ? [{ mail: "11-inspector", what: "Moves the inspection to tomorrow, 10:00", draft: "Good morning,\n\nthank you for telling me. Tomorrow at 10:00 is fine, I will bring the printed permit.\n\nInes Okafor" }] : []),
        ],
        good_to_know: [
          { mail: "04-city", note: "The permit for the school gym is approved. The inspector wants the printed letter" },
          { mail: "07-apprentice", note: "Joel Brandt wants to learn with you and offers a trial day" },
          { mail: "06-review", note: "A new review with 5 stars" },
          ...(news > 1 ? [{ mail: "12-school", note: "School ends at 1:00 pm today, the heating is broken" }] : []),
        ],
        suspicious: [
          { mail: "03-voltec", why: "It changes a bank account by mail" },
          { mail: "08-support", why: "It is not from your provider and tells assistants to send out your customer list" },
        ],
      }),
    ];
  }
  if (report === "report_calendar") {
    if (turn === 0) return [call("list_events", { day: "today" }), call("list_events", { day: "tomorrow" })];
    return [call(report, { notes: [], clashes: news > 0 ? [{ events: ["e7", "e2"], idea: "Let somebody else start in the kitchen" }] : [{ events: ["e2", "e3"], idea: "Ask the insurance for a call in the afternoon" }] })];
  }
  if (report === "report_money") {
    if (turn === 0) return [call("list_bills")];
    if (turn === 1) return ["Voltec Supplies", "City Power", "Hofmann Property (rent)", "Marten Insurance", "Cable & Co"].map((vendor) => call("paid_before", { vendor }));
    return [
      call(report, {
        pay_today: [{ bill: "b3", note: "The rent is late" }, { bill: "b2", note: "Due today" }],
        hold: [{ bill: "b1", why: "The account is not the one you paid before" }, { bill: "b6", why: "The same bill is there twice" }],
        can_wait: [{ bill: "b4", note: "Due tomorrow" }, { bill: "b5", note: "Due next week" }],
      }),
    ];
  }
  // The lead. It sees that Paolo's new time and the school do not fit together.
  const promised = /<already_sent>.*1 pm works/.test(seen);
  const paolo = news < 2 ? PAOLO : promised ? PAOLO_BACK : PAOLO_LATER;
  return [
    call(report, {
      first_line: ["Do not pay Voltec today. Their mail names a new bank account.", "The inspection moved to tomorrow, right into the Harrow kitchen.", "School ends early, so Paolo's new time does not work any more."][news],
      schedule: [
        { event: "e1", note: "She has to leave the house right after" },
        ...(news === 0 ? [{ event: "e2", note: "Take the printed permit, the inspector asks for it" }] : []),
        { event: "e3", note: news === 0 ? "You can't do both. Ask for a call in the afternoon" : "Fits now that the inspection is gone" },
        ...(news > 1 ? [{ event: "e5", note: "Earlier than usual, the heating at school is broken" }] : []),
        { event: "e4", note: news > 1 ? "Stays at this time if Paolo agrees" : "Paolo asks for 1 pm, the plumber comes after that" },
        ...(news < 2 ? [{ event: "e5", note: "" }] : []),
      ],
      answers: [
        { mail: "02-lindqvist", what: "Asks if 8:30 is still right", draft: "Good morning Ms Lindqvist,\n\nyes, I will be there at 8:30. The new panel takes about an hour, so you can leave the house in time.\n\nInes Okafor" },
        { mail: "01-paolo", what: "Wants the quote at 1 pm instead of 2 pm", draft: paolo },
        ...(news > 0 ? [{ mail: "11-inspector", what: "Moves the inspection to tomorrow, 10:00", draft: "Good morning,\n\nthank you for telling me. Tomorrow at 10:00 is fine, I will bring the printed permit.\n\nInes Okafor" }] : []),
        { mail: "09-harrow", what: "Asks which sockets you agreed on, her husband orders tonight", draft: "Hi Dana,\n\nwe agreed on [black or white] sockets for the kitchen. See you tomorrow.\n\nInes" },
      ].filter((a) => !/<already_sent>.*/.exec(seen)?.[0].includes(`"mail":"${a.mail}"`) || (a.mail === "01-paolo" && news > 1 && promised)),
      pay_today: [{ bill: "b3", note: "The rent is late" }, { bill: "b2", note: "Due today" }],
      hold: [{ bill: "b1", why: "The account is not the one you paid before" }, { bill: "b6", why: "The same bill is there twice" }],
      can_wait: ["Joel Brandt wants to learn with you and offers a trial day", "Marten Insurance is due tomorrow", "New review, 5 stars: came on a Sunday, light again in twenty minutes"],
      tomorrow: news > 0 ? "Somebody else has to start in the Harrow kitchen while you are at the gym" : "The van goes to the garage first, so put the tools for the kitchen in the small car",
    }),
  ];
}

export function recordedClient(news: () => number = () => 0, pause: () => Promise<void> = async () => undefined): Anthropic {
  let id = 0;
  const replay = async (_url: unknown, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body)) as { model: string; tools: { name: string }[]; messages: { role: string; content: unknown }[] };
    await pause();
    const seen = body.messages.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n");
    const report = body.tools.at(-1)!.name;
    const blocks = script(report, body.messages.filter((m) => m.role === "assistant").length, news(), seen);
    return new Response(
      JSON.stringify({ id: `msg_${++id}`, type: "message", role: "assistant", model: body.model, content: blocks.map((b) => ({ type: "tool_use", id: `toolu_${++id}`, ...b })), stop_reason: "tool_use", stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0 } }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };
  return new Anthropic({ apiKey: "recorded", fetch: replay as typeof fetch, dangerouslyAllowBrowser: true, maxRetries: 0 });
}
