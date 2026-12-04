---
type: Goal
title: "agent-outcomes"
description: "Outcomes swept from the repository (merges, their pull requests and check runs, rework within 30 days, units of work), joined to recorded sessions with evidence and a confidence, ending in one number: the rework rate and the red-main rate by model and effort."
status: done
from: explorations/agent-metrics
---

# `agent-outcomes`

Graduated from [the agent-metrics exploration](../../explorations/agent-metrics/README.md) on 2026-12-03. The plan
is its [brief](../../explorations/agent-metrics/BRIEF.md), section "`agent-outcomes`" and the Map. It rests on
[report 01](../../explorations/agent-metrics/research/01-what-exists.md) (beep-effect never collected an outcome),
[report 02](../../explorations/agent-metrics/research/02-the-field.md) (outcomes from git and CI) and
[report 03](../../explorations/agent-metrics/research/03-the-adhd-run.md), "Outcomes: the merged commit is the
root" (what the attack on outcomes found, and the amended sweep).

## Objective

Every merge to `main` has outcome rows taken from the repository itself: its pull request, its check runs, whether
its lines were rewritten within 30 days, whether `main` went red on it, and the unit of work it belongs to.
Recorded sessions are linked to those merges by evidence with a confidence, and one command prints the first true
number: the rework rate and the red-`main` rate by model and effort, each with what it could not judge.

## Non-goals

- One score: rework and red `main` are reported apart and never added together.
- Inferred "scars": a fix soon after on the same files is not shown to an agent as a counterexample here.
- Cost: list price, subscription use and real spend are not computed; only token counts, as recorded.
- The proxy as a witness, and any harness other than Claude Code (`agent-record` 9 waits on step 5 of this goal).
- Review findings as outcomes: they wait on Benjamin's answer about where the quality loop writes its rounds.
- Briefings, the MCP server and the loop: those are `agent-briefings` and `agent-loop`.
- No change to beep-effect's ai-metrics, and none to Phoenix on dankserver; no standing server of any kind.
- `Pr/Reverts.rules.ts` is not reused for rework: it answers a different question.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Commands only: every runnable part is a command of a CLI (`docs/standards/commands-only.md`); no script.
- Schema first, then the service contract, then the implementation (`docs/standards/schema-first.md`). The
  Outcome and Link layers are the schemas `agent-record` 1 writes; this goal adds no second model of them.
- Nothing cut from a session reaches this public repository or a pull request: no coverage line, no machine note,
  no session text. A person promotes a finding by rewriting it.
- No deploy by an agent: anything that ships to Cloudflare goes by the deploy workflow when Benjamin asks.
- Outcomes come from a sweep of first-parent `main` that can be re-run, never from an event that may be
  cancelled; a re-run over the same commits adds nothing.
- An outcome never defaults to success: a merge the sweep could not judge is "unknown", and is counted as such.
- A session is linked to a merge by evidence with a confidence. The pull-request footer is kept as a claim only,
  since it names the opener alone.
- Rework is rewrites of a merge's added lines within 30 days, by blame; a rewrite by a later step of the same goal
  is left out. Its precision is measured on a hand-read sample before any number uses it.
- Nothing inventory-specific in the model: a repository is a field on every record, and the kinds of unit of
  work are declared in a file of this repository, never in the schema.
- A person is their GitHub login, the same name commits and pull requests carry; no mapping table.
- Only enrolled repositories are swept and joined.

## Acceptance

- [x] Step 1: `bun run beep agents outcomes` walks first-parent `main` from the last recorded commit and writes a
      merge, its pull request and its check runs for each; run twice in a row, the second run writes nothing new
      and says so; a merge whose checks it cannot read is written as "unknown", not as passed.
- [x] Step 2: a kinds file (to be made) declares exploration, goal and step; the reader fills a unit of work for
      every goal and every step of `goals/*/PLAN.md`, each with the identifier `bun run beep docs graph` gives
      (`goals/forms`, `goals/forms#7`), and a merge is tied to the units it touched.
- [x] Step 3: each merge carries a rework mark by blame within 30 days, a rewrite by a later step of the same goal
      left out; the step's history gives the precision on a hand-read sample with the sample's size, and no
      number reads the mark before that line is written.
- [x] Step 4: a command of `bun run beep agents` (its name to be made) prints coverage, the share of merges that
      reach a session, before any other figure; every link it writes carries its evidence (git facts, the footer
      as a claim) and a confidence.
- [x] Step 5: one command prints the rework rate and the red-`main` rate by model and effort, two figures never
      added together, each with how many merges it could judge and how many it could not.
- [x] Step 6: for each decision, the agreement `decisions-frozen` 2 computes (agree, against or unknown) is read
      into an outcome row; this goal does not compute it again, and a decision without it is "unknown".
- [x] Every fixture a step adds is built in its test's own code: `git diff origin/main...HEAD --stat -- '*.jsonl'
      '*.parquet'` on each step's branch is empty.

## Decisions deferred until their steps

These choices were made when their steps were reached.

- Step 4 settled the footer question in [Keep the current pull request footer](../../explorations/agent-metrics/decisions/2026-12-03-keep-the-current-pull-request-footer.md).
- Before step 6, Benjamin chose [to keep private quality review round receipts](../../explorations/agent-metrics/decisions/2026-12-03-keep-private-quality-round-receipts.md).

## Decisions

All in [the packet's decisions](../../explorations/agent-metrics/decisions/), one file each. This goal stands on:

- [The rebuild machine runs the outcome sweep](../../explorations/agent-metrics/decisions/2026-12-03-the-rebuild-machine-runs-the-outcome-sweep.md): an hourly machine timer resumes from the recorded checkpoint.
- [The brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md): signed as
  written, goals seeded only.
- [Four goals in order](../../explorations/agent-metrics/decisions/2026-12-03-agent-metrics-four-goals-in-order.md): this is the
  second, after `agent-record`.
- [Held up is rework within thirty days](../../explorations/agent-metrics/decisions/2026-12-03-held-up-is-rework-within-thirty-days.md):
  rework by blame, red `main`, reverts.
- [A generic unit of work](../../explorations/agent-metrics/decisions/2026-12-03-a-generic-unit-of-work.md): one
  neutral record, kinds declared per repository.
- [One harness end to end first](../../explorations/agent-metrics/decisions/2026-12-03-one-harness-end-to-end-first.md):
  Claude Code alone, to one true number.
- [Built here, liftable](../../explorations/agent-metrics/decisions/2026-12-03-built-here-liftable.md): nothing
  inventory-specific in the model.
- [A person is a GitHub login](../../explorations/agent-metrics/decisions/2026-12-03-a-person-is-a-github-login.md):
  sessions join outcomes with no mapping table.
- [Nothing from sessions in the public repository](../../explorations/agent-metrics/decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md):
  no session content on pull requests.
- [Enrolled repositories only](../../explorations/agent-metrics/decisions/2026-12-03-enrolled-repositories-only.md):
  only enrolled repositories are swept and joined.
- [All of the data](../../explorations/agent-metrics/decisions/2026-12-03-all-of-the-data.md): model and effort are
  fields; unrecorded means unknown.

A step that meets a new question writes it there.

Opened from [the packet brief](../../explorations/agent-metrics/BRIEF.md). The merge sweep, the rework rule, units of work, the session-to-merge link and the first number. Waits on: `agent-record` 5.
