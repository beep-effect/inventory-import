---
type: Brief
title: Brief
description: "Four goals, in order, that give the team a record of what coding agents did and how their work fared: each harness's own files kept on R2, tables rebuilt from them, outcomes swept from the repository, an MCP server of briefings and read-only SQL, and a scheduled agent that opens pull requests."
---

# Brief

## Problem

This repository is built almost entirely through coding agents, on six or more harnesses, and nothing records
them ([report 01](research/01-what-exists.md)). Which model, effort or skill produces work that
holds up is not known; a rule or a skill is added on a feeling and never checked.

beep-effect has a system for this, and its history is the warning. It parsed two harnesses into three overlapping
stores, refused content by design, never collected an outcome and never ran an experiment. It stopped for a month
unseen. A rebuild spent its effort proving delivery and ended with every harness route "Unknown". It assumed one
person on one machine. What lasted was a census and a wait timer: one cheap mechanism each.

The field has moved, and not to a product that does this ([report 02](research/02-the-field.md)). The trace
platforms are viewers with their own stores; the span vocabularies are still at Development status; the tools
that parse many harnesses' files keep a store per machine. What the five research lanes agree on is the shape
Benjamin chose: open files on object storage as the record, an engine that reads them, outcomes taken from git
and CI, and a harness changed only by a reviewed pull request.

## Appetite

Four goals, each able to stop without the next. `agent-record` is nine pull requests, `agent-outcomes` six,
`agent-briefings` five, `agent-loop` four. A pull request is about half a day; one that runs past a day is
reported and the rest of its goal waits. The first four steps of `agent-record` are worth having alone: this
repository's Claude Code sessions, kept whole, off the machine.

Running cost: R2 storage for one repository's sessions is under a dollar a month; the ingest Worker is within
the Workers plan the app already uses. No server is kept alive.

## Sketch

The rules behind every step. Each is a decision of 2026-12-03 in [decisions/](decisions/), but for the two marked
as proposed, which Benjamin accepts or strikes by signing:

- **The record is each harness's own files**, secret-stripped on the machine, kept on R2. Every table is rebuilt
  from them by a versioned parser; a file no parser reads is a counted "unread" row.
- **All of the data.** A run's settings (the model asked for and the model that answered, effort, ultracode, fast
  mode, the harness and its version, the route) are fields of the model. A setting a harness does not record is
  "unknown", never a default.
- **Nothing is merged at collection.** One run seen by the orchestrator, the harness and the proxy is one row
  each; "these are the same run" is a separate claim with its rule and its evidence, and can be recomputed.
- **Silence is not zero.** Every collector run writes a receipt for each source: covered, idle, could not parse,
  or absent. The ingest Worker's daily timer tells Benjamin privately when a machine has gone quiet.
- **Outcomes come from the repository**, by a sweep of `main` that can be re-run, never from an event that may
  be cancelled. A merge held up unless its lines are rewritten within 30 days or `main` went red on it. Proposed,
  from beep-effect's lessons ([report 01](research/01-what-exists.md)): an outcome never defaults to success.
- **Proposed: a session is linked to a merge by evidence with a confidence**, not by what the pull request says
  of itself. The footer names one session a pull request, always the opener
  ([report 03](research/03-the-adhd-run.md)), so it is kept as a claim.
- **Scope is a list.** A machine sends only the sessions of the repositories it enrolled. A person is a GitHub
  login, bound to the token the Worker issued.
- **Nothing cut from a session reaches the public repository.** A person promotes a finding by rewriting it.
- **A viewer is a view.** No trace viewer runs all the time; a command exports a session as OpenTelemetry into one
  started when wanted. No table format sits over the files at first.
- **The loop opens pull requests** and can do nothing else to the harness.

### The model, in five layers

| Layer | Records | Written by |
| --- | --- | --- |
| Evidence | a source (one harness's store on one machine), a captured segment (the bytes, their hash, how they were captured), a manifest for each upload, a receipt for each source for each run, a tombstone | the collector, on the machine |
| Witness | a session as one harness saw it (harness, its own id, person, machine, account, repository, worktree, branch), its settings, turns, model calls with usage, tool calls, skill uses, sub-agent spawns, waits on a person, compactions | the rebuild, from evidence |
| Claim | two witness records are the same run, or one is part of, or was spawned by, the other; each with a rule, the rule's version and how far its source is trusted | the rebuild, recomputable |
| Outcome | a merge, its pull request, its check runs, a rework mark, a revert, a unit of work (a kind the repository declares: here exploration, goal, step, round) | the sweep, from the repository |
| Link | a session belongs to a merge or a unit of work, with its evidence and a confidence | the join, recomputable |

Only the Evidence layer is the record. Everything below it is rebuilt, so a parser fault, a new field or a better
rule costs a rebuild and loses nothing.

### `agent-record`

1. **The schemas and the service contracts (the first slice begins).** The five layers as Effect Schemas, and
   the ports: a source reader, a redactor, a store of evidence, a reader of tables. No implementation. ATIF 1.8
   and beep-effect's coverage shapes are read first; the package layout is asked of Benjamin here.
2. **Claude Code capture.** `bun run beep agents capture` reads the enrolled repositories' session files under
   `~/.claude/projects` by byte offset, sub-agent and workflow files included, into segments in a local outbox.
   It writes a receipt. Nothing leaves the machine.
3. **Redaction.** Known secret formats, high-entropy strings and the machine's own secret values are replaced by
   typed placeholders and counted. A test session with planted secrets must come out clean on every run.
4. **The ingest Worker and the bucket.** An R2 bucket and a Worker in the Alchemy stack: a token for each writer,
   append only, the sender stamped by the Worker. `bun run beep agents enroll` issues a machine's token and
   writes its list of repositories. `bun run beep agents send` empties the outbox.
5. **The rebuild.** `bun run beep agents rebuild` turns evidence into the Witness tables as date-partitioned
   Parquet beside it, each row carrying its parser's version; a file it cannot read is an "unread" row.
6. **The timer on the machine and the watcher off it.** Capture and send run on a schedule; the Worker's daily
   cron reads the receipts and sends the private notice.
7. **Erase.** `bun run beep agents erase` removes a session or a secret by fingerprint and leaves a tombstone.
8. **Claims.** The same-run, part-of and spawned-by rules over Claude Code's own records (a session and its
   sub-agents and workflow children).
9. **The next harness**, one a pull request, after `agent-outcomes` step 5. Proposed order: T3 Code first (it
   holds the only crosswalk), then Codex, then Grok; the order is asked at that step. Each declares how its
   store is captured.

### `agent-outcomes`

1. **The sweep.** `bun run beep agents outcomes` walks first-parent `main` from the last recorded commit and
   writes a merge, its pull request and its check runs. It is run on a schedule and can be re-run.
2. **Units of work.** A small file declares this repository's kinds; a reader fills them from `goals/` and
   `explorations/` by the identifiers `documents-graph` gives.
3. **Rework.** Lines a merge added that later commits rewrite within 30 days, by blame; a rewrite by a later step
   of the same goal is left out. Its precision is measured on a hand-read sample before any number uses it.
4. **The link.** Sessions joined to merges from the session's own git facts, the footer as a claim, and T3's
   crosswalk once it is captured; every link with its evidence and a confidence. Coverage (the share of merges
   that reach a session) is the first figure reported.
5. **The first number.** One command prints the rework rate and the red-`main` rate by model and effort, each
   with how many merges it could judge and how many it could not.
6. **The decisions.** Whether Benjamin chose with or against the recommendation, read from the decision files'
   own fields once `decisions-frozen` has added them.

### `agent-briefings`

1. **The MCP server**, a command of the CLI on the agent's machine, with one tool: read-only SQL over the tables.
2. **Briefings.** Built on a schedule for each package and each skill from events with a stated link only; each
   stamped with when it was built and what it could not see. A second tool serves them.
3. **What was read.** Which briefings a session read, taken afterwards from that session's own tool calls.
4. **Export to a viewer.** `bun run beep agents view <session>` starts a viewer locally and sends it the session
   as OpenTelemetry spans.
5. **Wired in.** The server is added to the repository's agent configuration for each harness that takes one.

### `agent-loop`

1. **Where it runs and what it may read**, asked of Benjamin with the options of the day.
2. **Replay candidates.** It cuts a failing case from a reworked or reverted session and stores it on R2.
3. **A pull request with its evidence.** It changes one skill, rule, hook or doc, states its evidence as counts
   and what it expects to move, and marks itself as the loop's.
4. **Settling.** After the stated time it reports whether what it expected happened, on the pull request's own
   outcome rows.

## Rabbit holes

- **Every harness before one.** beep-effect's enrollment goal ended with none. One harness, to a number, first.
- **Proof of delivery before data.** A receipt for each run is enough; byte-level ceremony is not built.
- **A neutral transcript format.** ATIF and the OpenTelemetry names are read, and an export may target them; the
  record stays the harness's own bytes, so no format has to be right.
- **One score.** Rework and red `main` are reported apart, each with what it could not judge.
- **Inferred "scars".** A fix soon after on the same files is not shown to an agent as a counterexample until its
  precision has been measured.
- **Cost.** List price, subscription use and real spend are three numbers; only token counts are reported at
  first.
- **The proxy as a witness.** It keeps no record today; making it keep one is its own decision.
- **Personal data by a model.** Not built; scope is enrolled repositories, and names and prose stay.

## No-gos

- No session content, and nothing cut from one, in this repository or on a pull request.
- No standing server: no Phoenix, Langfuse, Postgres or ClickHouse kept alive for this.
- No change to beep-effect's ai-metrics, and none to Phoenix on dankserver.
- No sessions of a repository that is not enrolled.
- No change to the harness by the loop except through a pull request Benjamin merges.
- No script: every runnable part is a command of a CLI (`docs/standards/commands-only.md`).
- No deploy by an agent: the bucket and the Worker ship by the deploy workflow when Benjamin asks.

## Map

| Part | Goal and step | Exists or new |
| --- | --- | --- |
| Schemas of the five layers, the ports | `agent-record` 1 (first slice) | NET-NEW; read first: ATIF 1.8, beep-effect `packages/tooling/library/ai-metrics/src/observation-inventory.ts` |
| Claude Code session reader | `agent-record` 2 | extends `packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts` and `Sources.schema.ts`; byte-offset cursors after beep-effect's `transcript-page.ts` |
| Redactor and its canary test | `agent-record` 3 | NET-NEW; beep-effect's `privacy.ts` read first |
| R2 bucket, ingest Worker, tokens | `agent-record` 4 | NET-NEW in `packages/infra` (`Inventory.stack.ts` holds the stack) |
| Rebuild to Parquet, DuckDB reader | `agent-record` 5 | NET-NEW; a DuckDB driver package made with `bun run beep create-package` |
| Timer and watcher | `agent-record` 6 | NET-NEW; the Worker's cron |
| Erase and tombstones | `agent-record` 7 | NET-NEW |
| Claims | `agent-record` 8 | NET-NEW |
| Merge sweep | `agent-outcomes` 1 | NET-NEW; reads what `bun run beep pr` and `bun run beep ci` already read |
| Units of work | `agent-outcomes` 2 | rests on `goals/documents-graph` (`bun run beep docs graph`) |
| Rework by blame | `agent-outcomes` 3 | NET-NEW; `Pr/Reverts.rules.ts` answers a different question and is not reused |
| Session to merge link | `agent-outcomes` 4 | reads the footer through `Pr/Provenance.schema.ts`; NET-NEW join |
| Decisions for or against | `agent-outcomes` 6 | waits on `goals/decisions-frozen` step 2 |
| MCP server | `agent-briefings` 1 | NET-NEW; the `mcp` file kind of a host layer (`docs/architecture.md`) |
| Export to a viewer | `agent-briefings` 4 | NET-NEW; span keys beside `@beep/observability` `Keys.vocab.ts` |
| The loop | `agent-loop` | NET-NEW |

Later, when `agent-outcomes` step 5 has printed its number: more harnesses (`agent-record` 9). Later, when two
writers must change one table or a reader needs a past day: a table format. Later, when a second person joins:
who may read content, and a viewer that stays up. Later, when the replay candidates number in the tens: a replay
runner, and whether the loop may be trusted further.

## Deferred

Each is logged as open in its goal and asked when its step is reached:

- The package layout and family (`agent-record` 1).
- How the private notice reaches Benjamin, and its threshold (`agent-record` 6).
- Whether a reader other than the MCP server on an enrolled machine is let in, and how (`agent-briefings` 1).
- Whether the footer gains the person, the machine and a mark for the loop (`agent-outcomes` 4).
- Whether the quality loop writes its rounds where they last, so a review finding can be an outcome
  (`agent-outcomes`, after step 5).
- Where the loop runs, how often, how many pull requests it may have open, and what it must show first
  (`agent-loop` 1).
- Whether the proxy keeps a record of each request.
- The order in which the other harnesses are added (`agent-record` 9).
- Who may read content, asked when a second person joins.
