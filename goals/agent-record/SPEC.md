---
type: Goal
title: "agent-record"
description: "This repository's Claude Code sessions kept whole on R2 after secrets are stripped on the machine, with a receipt for each run, tables rebuilt from the files, erase by command, and the next harnesses added one at a time."
status: done
from: explorations/agent-metrics
---

# `agent-record`

Graduated from [the agent-metrics exploration](../../explorations/agent-metrics/README.md) on 2026-12-03. The plan
is its [brief](../../explorations/agent-metrics/BRIEF.md), section `agent-record` of the Sketch; it rests on
[report 01](../../explorations/agent-metrics/research/01-what-exists.md) (what exists here and in beep-effect),
[report 02](../../explorations/agent-metrics/research/02-the-field.md) (the field) and
[report 03](../../explorations/agent-metrics/research/03-the-adhd-run.md) (the ideas weighed and the ones ruled
out).

## Objective

Each harness's own session files, for the repositories a machine enrolled, are kept whole on R2 after secrets are
stripped on that machine, with a receipt for each source on each run. The Evidence layer is the record; the Witness
tables and the claims are rebuilt from it by a versioned parser, so a parser fault or a new field costs a rebuild
and loses nothing. Claude Code comes first, end to end; the other harnesses follow one a pull request.

## Non-goals

From the brief's No-gos and Rabbit holes, the ones that touch this goal:

- Every harness before one: only Claude Code until `agent-outcomes` step 5 has printed its number.
- Proof of delivery before data: a receipt for each run is enough, and no byte-level ceremony is built.
- A neutral transcript format as the record: ATIF and the OpenTelemetry names are read, and the record stays the
  harness's own bytes.
- The proxy as a witness: it keeps no record, and making it keep one is its own decision.
- Personal data found by a model: names and prose stay; scope is the enrolled repositories.
- No table format over the files at first: plain date-partitioned Parquet.
- No standing server: no Phoenix, Langfuse, Postgres or ClickHouse kept alive for this.
- No change to beep-effect's ai-metrics, and none to Phoenix on dankserver.
- No sessions of a repository that is not enrolled.
- Outcomes, links to merges, the MCP server and the loop are the goals `agent-outcomes`, `agent-briefings` and
  `agent-loop`.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Commands only: each runnable part is a command of a CLI (`docs/standards/commands-only.md`), never a script.
- Schema first, then the `Context.Service` contract, then the implementation (`docs/standards/schema-first.md`).
  Step 1 writes the five layers and the ports and nothing else.
- Nothing cut from a session appears in this public repository or on a pull request: no fixture, no excerpt, no
  coverage or machine note. The canary session of step 3 is made up, not cut from a real one.
- No deploy by an agent: the bucket and the Worker ship by the deploy workflow when Benjamin asks.
- Nothing inventory-specific in the model: a repository is a field on every record.
- Every record carries a person (a GitHub login, stamped by the Worker from the token), a machine and an account.
- Everything a harness records is kept; a run's settings are fields of the model, and a setting a harness does not
  record is "unknown", never a default.
- Nothing is merged at collection: one run seen by several recorders is one row each, and "the same run" is a
  claim.
- A machine reads past the enrollment check only the sessions of the repositories it enrolled.
- Each source declares how it is captured (an append-only file by byte offset, a file rewritten whole, a SQLite
  store by its change column).
- Silence is not zero: every collector run writes a receipt for each source, covered, idle, could not parse or
  absent.
- Redaction replaces each hit with a typed placeholder and counts it in the manifest; the session still uploads.
- The Worker appends for every writer and deletes only for the erase command, under a token of its own.

## Acceptance

- [x] Step 1: the five layers (Evidence, Witness, Claim, Outcome, Link) are Effect Schemas and the four ports (a
      source reader, a redactor, a store of evidence, a reader of tables) are `Context.Service` contracts, with no
      implementation; their tests decode a sample of each record and refuse a run setting given a default.
- [x] Step 2: `bun run beep agents capture` writes segments of the enrolled repositories' sessions under
      `~/.claude/projects` (sub-agent and workflow files included) to a local outbox and a receipt for each source;
      a second run with no new bytes adds no segment and writes an idle receipt. Nothing leaves the machine.
- [x] Step 3: the test session with planted canary secrets (known formats, a high-entropy string, a value set in
      the test's environment) comes out with no canary left on every run of `bun run check`, and the manifest's
      counts match the plants by type.
- [x] Step 4: `bun run beep agents enroll` issues a machine's token and writes its list of repositories;
      `bun run beep agents send` empties the outbox through the Worker; a test shows the Worker stamps the sender,
      refuses an overwrite and refuses a delete under a writer's token. Deployed only when Benjamin asks.
- [x] Step 5: `bun run beep agents rebuild` writes the Witness tables as date-partitioned Parquet beside the
      evidence, each row with its parser's version, and prints the count of sessions read and of "unread" rows; a
      second rebuild over the same evidence gives the same rows. The reader of tables, a DuckDB driver package
      made with `bun run beep create-package`, returns those rows by a glob over the partitions.
- [x] Step 6: capture and send run on a schedule on the machine; the Worker's daily cron, given receipts in a test,
      raises a notice for a quiet machine and none for an idle one, sent the way Benjamin chose.
- [x] Step 7: `bun run beep agents erase` removes a session, or a secret by fingerprint, deletes its objects
      through the Worker, rebuilds without them, and leaves a tombstone that names what was erased and why, never
      the value.
- [x] Step 8: `bun run beep agents rebuild` writes the same-run, part-of and spawned-by claims over Claude Code's
      own records, each with its rule and the rule's version, and prints how many sub-agent and workflow files it
      could not tie to a parent.
- [x] Step 9: each added harness declares how its store is captured, writes receipts, and appears in the rebuild
      with its own "unread" count; the order is the one Benjamin gave.
- [x] Every count a command prints says what it could not judge beside it (unread files, sources that could not
      be parsed, files with no parent).

[Closure evidence](history/2026-12-04-closed.md) records the landed pull requests and the tests behind each item.

## Open, Benjamin's

From the brief's Deferred, the ones that belong to this goal, each asked at its step:

- The package layout and family (step 1).
- How the private notice reaches Benjamin, and its threshold (step 6).
- Whether the proxy keeps a record of each request: not asked by a step of this goal, and no step builds it.

## Decisions

All in [the packet's decisions](../../explorations/agent-metrics/decisions/), one file each. This goal rests on:

- [Capture T3 Code before Codex and Grok](decisions/2026-12-03-t3-code-first.md): one pull request per harness, in that order.

- [The brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md): signed as
  written; goals seeded, none started.
- [Four goals in order](../../explorations/agent-metrics/decisions/2026-12-03-agent-metrics-four-goals-in-order.md): record,
  outcomes, briefings, loop; harnesses added here.
- [One harness end to end first](../../explorations/agent-metrics/decisions/2026-12-03-one-harness-end-to-end-first.md):
  Claude Code alone, from capture to one number.
- [Raw files are the record](../../explorations/agent-metrics/decisions/2026-12-03-raw-files-are-the-record.md):
  harness bytes kept; tables rebuilt; nothing merged.
- [All of the data](../../explorations/agent-metrics/decisions/2026-12-03-all-of-the-data.md): everything kept;
  settings are fields; unknown is no default.
- [The record is files on R2](../../explorations/agent-metrics/decisions/2026-12-03-the-record-is-files-on-r2.md):
  open-format files in a bucket, any engine reads.
- [Plain files first](../../explorations/agent-metrics/decisions/2026-12-03-plain-files-first.md): raw files and
  partitioned Parquet, no table format.
- [An ingest Worker is the way in](../../explorations/agent-metrics/decisions/2026-12-03-an-ingest-worker-is-the-way-in.md):
  a token per writer, append only, sender stamped.
- [Redacted transcripts are shared](../../explorations/agent-metrics/decisions/2026-12-03-redacted-transcripts-are-shared.md):
  whole sessions, secrets stripped on the machine.
- [Redaction replaces and counts](../../explorations/agent-metrics/decisions/2026-12-03-redaction-replaces-and-counts.md):
  typed placeholders, counted, canaries prove it each run.
- [Kept and erased by command](../../explorations/agent-metrics/decisions/2026-12-03-kept-and-erased-by-command.md):
  nothing expires; erase leaves a tombstone.
- [Enrolled repositories only](../../explorations/agent-metrics/decisions/2026-12-03-enrolled-repositories-only.md):
  a machine sends only the repositories it lists.
- [Me now, team-shaped](../../explorations/agent-metrics/decisions/2026-12-03-me-now-team-shaped.md): Benjamin's
  machines first; person, machine, account on every record.
- [A person is a GitHub login](../../explorations/agent-metrics/decisions/2026-12-03-a-person-is-a-github-login.md):
  bound to the ingest token, stamped by the Worker.
- [Built here, liftable](../../explorations/agent-metrics/decisions/2026-12-03-built-here-liftable.md): nothing
  inventory-specific in the model; repository a field.
- [A generic unit of work](../../explorations/agent-metrics/decisions/2026-12-03-a-generic-unit-of-work.md): one
  neutral record in the Outcome layer's schema.
- [The ingest Worker watches for silence](../../explorations/agent-metrics/decisions/2026-12-03-the-ingest-worker-watches-for-silence.md):
  a daily cron sends a private notice.
- [Nothing from sessions in the public repository](../../explorations/agent-metrics/decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md):
  derived content stays on the private store.
- [No standing viewer](../../explorations/agent-metrics/decisions/2026-12-03-no-standing-viewer.md): nothing runs
  all the time; export is a later goal.

A step that meets a new question writes it there.

Opened from [the packet brief](../../explorations/agent-metrics/BRIEF.md). The model, Claude Code capture, redaction, the ingest Worker, rebuilt tables, receipts and the watcher. Waits on: Benjamin's word to start.
