/** One morning: read, check, ask the team, check again, put the page together. */
import { buildPage, changedRows, findProblems, type Page } from "./checks.js";
import type { Letter, Outbox } from "./outbox.js";
import type { Sources } from "./sources.js";
import { askTeam, type Listener, type Team } from "./team.js";

export type Edition = { page: Page; letters: Letter[]; revision: number; changed: Set<string> };

export async function writeEdition(team: Team, sources: Sources, outbox: Outbox, before: Edition | null, onStep?: Listener): Promise<Edition> {
  const findings = findProblems(sources);
  const brief = await askTeam(team, sources, findings, outbox.sent(), onStep);
  const page = buildPage(brief, sources, findings);
  return { page, letters: outbox.propose(page.answers), revision: before ? before.revision + 1 : 0, changed: changedRows(before?.page ?? null, page) };
}
