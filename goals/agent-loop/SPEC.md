---
type: Goal
title: "agent-loop"
description: "A scheduled agent that reads the record of agent sessions, keeps failing cases as private replay candidates, opens a pull request that changes one skill, rule, hook or doc with its evidence as counts, and later reports whether what it expected happened."
status: dropped
from: explorations/agent-metrics
---

# `agent-loop`

**Dropped on 2026-12-29** by [Benjamin's decision](../../explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md). The
[closing note](PLAN.md#closing-note) says what stays and how to take it up again. The text below is as it was.

Graduated from [the agent-metrics exploration](../../explorations/agent-metrics/README.md) on 2026-12-03. The plan
is its [brief](../../explorations/agent-metrics/BRIEF.md), section "`agent-loop`". It rests on
[report 01](../../explorations/agent-metrics/research/01-what-exists.md) (beep-effect's loops stopped at a report),
[report 02](../../explorations/agent-metrics/research/02-the-field.md) (self-editing playbooks showed weak gains,
and single runs mislead) and [report 03](../../explorations/agent-metrics/research/03-the-adhd-run.md) (the
directions the loop reads from, as amended).

## Objective

An agent that runs out of band reads the record and the outcomes the earlier goals build, and turns what it finds
into an ordinary pull request that Benjamin merges or closes. Each pull request states its evidence as counts and
what it expects to move, and the loop later reports, from that pull request's own outcome rows, whether it moved.

## Non-goals

From the brief's No-gos and Rabbit holes that touch the loop:

- No change to the harness except through a pull request Benjamin merges. The loop never merges, never pushes to
  `main` and never merges its own change when a replay improves.
- No session content, and nothing cut from one, in this repository or on a pull request. A replay candidate is
  kept on R2, never as a draft pull request or a committed fixture.
- No replay runner. It is later, when the replay candidates number in the tens, with whether the loop may be
  trusted further.
- No standing server for the loop or for what it reads: no Phoenix, Langfuse, Postgres or ClickHouse kept alive.
- No inferred "scars": a fix soon after on the same files is not used as a counterexample until its precision has
  been measured.
- No one score: rework and red `main` are read apart. No cost figure beyond token counts.
- No sessions of a repository that is not enrolled. No change to beep-effect's ai-metrics or to Phoenix on
  dankserver.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Commands only (`docs/standards/commands-only.md`): every runnable part is a command of a CLI, never a script.
- Schema first, then the `Context.Service` contract, then the implementation (`docs/standards/schema-first.md`):
  a replay candidate, a loop pull request's stated evidence and expectation, and a settling report are schemas
  before any code reads or writes them.
- Nothing cut from a session reaches this public repository: a pull request the loop opens carries counts, never a
  quote, a prompt, a tool output or a path from a session; a person promotes a finding by rewriting it.
- No deployment is made until further notice
  ([the decision](../../decisions/2026-12-24-no-deployments-until-further-notice.md)). The loop itself continues to propose changes by pull request.
- The loop reads only what step 1 records it may read, and writes only to its own prefix on R2 and to the pull
  requests it opens. It takes no write to the record of sessions.
- A loop pull request is judged like anyone's: by the same rework rule and red-`main` rule, on its own outcome
  rows.
- An outcome never defaults to success, and every number the loop states says how many cases it could judge and
  how many it could not.
- The loop runs where, as often as and with as many open pull requests as step 1 records, and shows first what
  step 1 says it must show.

## Acceptance

- [x] Step 1: Benjamin's answers on where the loop runs, how often, how many pull requests it may have open, what
      it must show before opening one and what it may read are decision files in
      [the packet's decisions](../../explorations/agent-metrics/decisions/) with `state: answered`, printed by
      `bun run beep decisions list`.
- [ ] Step 2: a command under `bun run beep agents` (to be made, its name set in step 2) cuts a failing case from a
      session the outcome tables mark reworked or reverted and writes it to the loop's prefix on R2. It prints how
      many sessions it read, how many candidates it wrote and how many it could not cut, each with its reason; a
      second run over the same record writes nothing new; `git status` after either run shows no file changed.
- [ ] Step 3: a pull request the loop opens through `bun run beep pr open` changes one skill, rule, hook or doc,
      is marked as the loop's, and its body states the evidence as counts (each with how many cases it could not
      judge), what it expects to move and by when. A test of the body's schema refuses a body that carries a
      redaction placeholder, or a marker string the test plants in the session it cuts from.
- [ ] Step 3: the loop has never more pull requests open than step 1 allows; with that many open, a run opens none
      and says so.
- [ ] Step 4: after the stated time, a command (to be made) prints for each loop pull request what it expected and
      what its outcome rows show (merged or closed, reworked or not, red `main` or not), with how many it could not
      judge; a pull request with no outcome rows yet is printed as "not yet judged", never as held up.
- [ ] The loop changed nothing on `main` by itself: every commit of the loop on `main` arrived by a pull request a
      person merged, which `gh pr list --state merged --search '<the loop's mark>' --json number,mergedBy` shows,
      each merged by a person and none by the loop's account.

## Open, Benjamin's

- Where the loop runs, how often, how many pull requests it may have open, and what it must show before it opens
  one (a count, a replay, repeated runs): asked at step 1, which is his.
- What the loop may read: carried from `agent-briefings` 1, which asks whether a reader other than the MCP server
  on an enrolled machine is let in, and how. Step 1 asks it again only if that answer does not cover the loop.
- Whether the pull-request footer gains a mark for the loop: asked at `agent-outcomes` 4. Step 3 uses the mark
  that answer gives, or a label if it gives none.
- Whether the loop may be trusted further, and a replay runner: later, when the candidates number in the tens.

## Decisions

All in [the packet's decisions](../../explorations/agent-metrics/decisions/), one file each. This goal stands on:

- [The loop opens pull requests](../../explorations/agent-metrics/decisions/2026-12-03-the-loop-opens-pull-requests.md):
  a person merges every change it makes.
- [Nothing from sessions in the public repository](../../explorations/agent-metrics/decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md):
  replay candidates stay on R2, evidence as counts.
- [Held up is rework within thirty days](../../explorations/agent-metrics/decisions/2026-12-03-held-up-is-rework-within-thirty-days.md):
  the rule that judges the loop's own changes.
- [The MCP server is briefings and read-only SQL](../../explorations/agent-metrics/decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md):
  the read-only surface the loop queries.
- [Whole sessions are shared](../../explorations/agent-metrics/decisions/2026-12-03-redacted-transcripts-are-shared.md):
  content is kept, so a failing case can be cut.
- [Raw files are the record](../../explorations/agent-metrics/decisions/2026-12-03-raw-files-are-the-record.md):
  replay reads the harness's own bytes, rebuilt as needed.
- [Kept and erased by command](../../explorations/agent-metrics/decisions/2026-12-03-kept-and-erased-by-command.md):
  old sessions stay for replay.
- [Four goals in order](../../explorations/agent-metrics/decisions/2026-12-03-agent-metrics-four-goals-in-order.md): the loop waits
  for a number to move.
- [The brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md): signed as written;
  seeded only, not started.

A step that meets a new question writes it there.

Opened from [the packet brief](../../explorations/agent-metrics/BRIEF.md). The scheduled agent that opens pull requests with its evidence. Waits on: `agent-outcomes` 5, `agent-briefings` 1.
