/** One agent: Claude works with a few tools until it hands in its report. Every report has a fixed form. */
import type Anthropic from "@anthropic-ai/sdk";
import * as z from "zod";

export type Tool<T extends z.ZodType = z.ZodType> = { name: string; description: string; input: T; run: (input: z.infer<T>) => unknown };
export const tool = <T extends z.ZodType>(t: Tool<T>): Tool => t as unknown as Tool;

export type Step = { agent: string; tool: string; input: unknown; problem?: string };
type Work<T extends z.ZodType> = {
  client: Pick<Anthropic, "messages">;
  model: string;
  agent: string;
  job: string;
  task: string;
  tools: Tool[];
  report: { name: string; description: string; form: T };
  onStep?: ((step: Step) => void | Promise<void>) | undefined;
};

export async function work<T extends z.ZodType>({ client, model, agent, job, task, tools, report, onStep }: Work<T>): Promise<z.infer<T>> {
  const form = (schema: z.ZodType) => z.toJSONSchema(schema) as Anthropic.Tool.InputSchema;
  const offered: Anthropic.Tool[] = [...tools.map((t) => ({ name: t.name, description: t.description, input_schema: form(t.input) })), { name: report.name, description: report.description, input_schema: form(report.form) }];
  const messages: Anthropic.MessageParam[] = [{ role: "user", content: task }];

  for (let turn = 0; turn < 15; turn++) {
    const answer = await client.messages.create({ model, max_tokens: 4000, system: job, tools: offered, messages });
    messages.push({ role: "assistant", content: answer.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of answer.content) {
      if (block.type !== "tool_use") continue;
      const reply = (content: string, is_error = false) => results.push({ type: "tool_result", tool_use_id: block.id, content, ...(is_error ? { is_error } : {}) });
      const chosen = block.name === report.name ? null : tools.find((t) => t.name === block.name);
      if (chosen === undefined) {
        const problem = `There is no tool called ${block.name}. You have: ${offered.map((t) => t.name).join(", ")}.`;
        await onStep?.({ agent, tool: block.name, input: block.input, problem });
        reply(problem, true);
        continue;
      }
      const checked = (chosen?.input ?? report.form).safeParse(block.input);
      const problem = checked.success ? undefined : checked.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      await onStep?.({ agent, tool: block.name, input: block.input, ...(problem ? { problem } : {}) });
      if (!checked.success) reply(`This does not fit the form. ${problem}`, true);
      else if (!chosen) return checked.data as z.infer<T>;
      else reply(JSON.stringify(await chosen.run(checked.data)));
    }
    messages.push({ role: "user", content: results.length ? results : `Hand in your work with ${report.name}.` });
  }
  throw new Error(`${agent} did not hand in a report.`);
}
