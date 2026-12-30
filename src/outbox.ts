/** The only way out. The agents have no access to it: a reply leaves when a person has approved exactly this text. */
import type { Answer } from "./checks.js";

export type Letter = { id: string; mail: string; to: string; name: string; subject: string; text: string; state: "waiting" | "sent" | "no" };

export class Outbox {
  private readonly letters = new Map<string, Letter>();
  constructor(private readonly send: (letter: Letter) => void | Promise<void>) {}

  /** New drafts replace the ones that still wait. What was sent stays sent. */
  propose(answers: Answer[]): Letter[] {
    for (const [id, l] of this.letters) if (l.state === "waiting") this.letters.delete(id);
    for (const { mail, draft } of answers) {
      const earlier = this.all().filter((l) => l.mail === mail.id);
      if (earlier.some((l) => l.text === draft)) continue;
      const id = earlier.length ? `${mail.id}+${earlier.length}` : mail.id;
      this.letters.set(id, { id, mail: mail.id, to: mail.address, name: mail.name, subject: `Re: ${mail.subject.replace(/^re:\s*/i, "")}`, text: draft, state: "waiting" });
    }
    return this.all();
  }
  sent() {
    return this.all().filter((l) => l.state === "sent").map(({ mail, text }) => ({ mail, text }));
  }
  all(): Letter[] {
    return [...this.letters.values()];
  }
  /** `text` is what the person saw and possibly changed. A gap like [black or white] has to be filled first. */
  async approve(id: string, text: string): Promise<Letter> {
    const letter = this.letters.get(id);
    if (!letter || letter.state !== "waiting") throw new Error("This reply is not waiting.");
    const gap = /\[[^\]]+\]/.exec(text);
    if (gap) throw new Error(`Fill the gap ${gap[0]} first.`);
    Object.assign(letter, { text, state: "sent" });
    await this.send(letter);
    return letter;
  }
  refuse(id: string) {
    const letter = this.letters.get(id);
    if (letter?.state === "waiting") letter.state = "no";
  }
}
