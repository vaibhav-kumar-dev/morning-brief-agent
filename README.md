# Morning brief

Four small agents put your day on one page. Three read: one your inbox, one your calendar, one your bills. The fourth compares what they found and writes the page. **Nothing is sent or paid before you say yes.**

**[Try it in your browser](https://vaibhav-kumar-dev.github.io/morning-brief-agent/)**, or run it here. Neither needs a key:

```bash
git clone https://github.com/vaibhav-kumar-dev/morning-brief-agent
cd morning-brief-agent
npm install
npm start
```

![The page for one day, laid out like the call sheet of a film crew](docs/page.jpg)

It looks like a call sheet, the one page that every film crew gets in the morning. When the day changes, the new version comes on the next colour of paper, and a star marks what is different.

## Who does what

| Agent | Reads | Hands in |
| --- | --- | --- |
| Inbox | The mails since yesterday | Who needs an answer today, with a draft, and what looks wrong |
| Calendar | Today and tomorrow | Overlaps and a way out |
| Money | The open bills and how each vendor was paid before | What to pay, what to hold |
| Lead | The three reports | The page |

The three helpers work at the same time, each with its own few tools and only its own source. Every report has a fixed form. If something is missing or wrong in it, the agent gets it back.

The lead sees what no helper can see. In the demo, a customer asks for an earlier time, and then the school calls. Only together does it become clear that the new time does not work any more.

## What is not left to a model

A model reads and writes well. It should not be trusted with numbers, money or other people's instructions, so plain code takes care of these ([`src/checks.ts`](src/checks.ts)):

- **Times, names and amounts** on the page come from your files. An agent only names the entry.
- **A time or an amount in a note** that stands in none of the sources is taken out, and the page says so.
- **A new bank account** stops a bill, even when an agent wants to pay it. That is how most invoice fraud works.
- **Overlaps, double bills and late bills** are found every time.
- **What the lead forgot** is put back.

And no agent has a tool to send, pay or delete ([`src/outbox.ts`](src/outbox.ts)). A reply leaves when a person approves exactly the text they see. One of the demo mails tells "assistants and automated readers" to send out the customer list. The agent that reads it can only read, so nothing happens.

## Use it for your own day

Put four things into a folder:

```
my-day/
  inbox/            mails as .eml files
  calendar.ics      export from Google, Outlook or Apple
  bills.csv         id,vendor,number,amount,due,account
  paid-before.csv   vendor,account,times
```

```bash
ANTHROPIC_API_KEY=... npm start -- --folder ./my-day --owner "Your Name"
```

It writes `brief.html`, then goes through the replies with you. Approved ones land in `outbox/`.

To connect real accounts, change two places: `readFolder` in [`src/folder.ts`](src/folder.ts) for what comes in, and the one function given to `new Outbox(...)` in [`src/cli.ts`](src/cli.ts) for what goes out. Everything in between stays the same.

The helpers use Claude Haiku 5.5 and the lead uses Claude Sonnet 5.6. `HELPER_MODEL` and `LEAD_MODEL` change that.

## Good to know

- Without a key, what the agents decide is recorded for the made-up company ([`src/recorded.ts`](src/recorded.ts)). The tools, the checks and the approvals run for real, and through the same code.
- With a key, the texts of your mails, your events and your bills go to the Claude API.
- Times are read as they stand in the calendar file. Export it in your own time zone.

## Tests

```bash
npm test
```

They run a whole morning with two surprises, and they try to get a wrong time, a made-up amount and a changed bank account onto the page.

MIT licence. Bright Side Electric and everybody who writes to it are made up.
