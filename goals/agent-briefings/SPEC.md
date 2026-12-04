---
type: Goal
title: "agent-briefings"
description: "An MCP server on the agent's machine that serves prebuilt briefings and read-only SQL over the rebuilt tables, a record of which briefings a session read, and a command that exports one session into a viewer started when wanted."
status: done
from: explorations/agent-metrics
---

# `agent-briefings`

Graduated from [the agent-metrics exploration](../../explorations/agent-metrics/README.md) on 2026-12-03. The plan
is its [brief](../../explorations/agent-metrics/BRIEF.md), "`agent-briefings`"; what the field offers and the
read-only SQL pattern are [report 02](../../explorations/agent-metrics/research/02-the-field.md), and the briefing
idea with what its attack amended is [report 03](../../explorations/agent-metrics/research/03-the-adhd-run.md).
beep-effect's unused viewer is [report 01](../../explorations/agent-metrics/research/01-what-exists.md).

## Objective

An agent at work can ask the record what has gone wrong before in the package or skill it is touching, as a small
dated briefing, and can put any other question to the tables as read-only SQL. Which briefings a session read is
known afterwards from its own tool calls, and a person can read one session in a viewer started for the purpose.

## Non-goals

The brief's No-gos that touch this goal: no session content, and nothing cut from one, in this repository or on a
pull request, a briefing included; no standing server (no Phoenix, Langfuse, Postgres or ClickHouse kept alive);
no change to beep-effect's ai-metrics or to Phoenix on dankserver; no sessions of a repository that is not
enrolled. Its rabbit holes that touch it: no neutral transcript format (an export may target OpenTelemetry, the
record stays the harness's own bytes); no single score; no inferred "scar" shown to an agent until its precision
is measured; no cost figure beyond token counts. The MCP server takes no writes, and an agent files no note about
its own session. A sign-in service, a consent screen and a viewer that stays up wait for a second person.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Commands only (`docs/standards/commands-only.md`): the server and the export are commands of a CLI, and nothing
  runnable is a script.
- Schema first, then the `Context.Service` contract, then the implementation (`docs/standards/schema-first.md`).
- Nothing cut from a session reaches this public repository: a briefing is built from the private store and is
  never committed, and no test fixture, pull request body or history file carries session content.
- No deploy by an agent; anything that ships does so by the deploy workflow when Benjamin asks.
- The server runs on the agent's machine as a command of the CLI, reads R2, and has two kinds of tool: read-only
  SQL and briefings. A statement that would write is refused.
- A briefing carries only events with a stated link (a pull request merged as a revert, a decision made against
  the recommendation, a quality-loop hold), each as a dated event, and is stamped with when it was built and what
  it could not see. An inferred link stays out until its precision has been measured.
- Which briefings a session read is taken from that session's own tool calls, never from anything the agent
  copies.
- A viewer is a view: the export is standard OpenTelemetry into a viewer started locally when wanted, and it is
  the only place a viewer's vocabulary appears. Its span keys sit beside `@beep/observability`'s
  `packages/foundation/primitive/observability/src/Keys.vocab.ts`.
- The server is the `mcp` file kind of a host layer (`docs/architecture.md`). Its package is to be made by the
  layout Benjamin gives at `agent-record` step 1; no package name is chosen here.
- A setting a harness does not record is read as "unknown", never a default; rework and red `main` are shown
  apart, each with what it could not judge.

## Acceptance

- [x] Step 1: an MCP client connected to the server command lists one tool, read-only SQL; a `SELECT` over the
      Witness tables returns rows, and an `INSERT`, a `DELETE`, a `COPY ... TO` and an `ATTACH` are each refused
      with the reason, shown by a test of the server.
- [x] Step 2: the briefings are built on a schedule for each package and each skill, and a second tool serves
      them; each briefing states when it was built, how many events it holds and what it could not see (sessions
      unread, merges with no link). A test shows an event with only an inferred link left out.
- [x] Step 2: a test builds a briefing from a session holding a planted marker and shows it is written only under
      the private store's prefix; `git grep <marker>` on the branch finds nothing.
- [x] Step 3: a command prints, for a session, the briefings it read, taken from its tool calls; over a day it
      prints how many sessions it could read tool calls for and how many it could not.
- [x] Step 4: `bun run beep agents view <session>` starts a viewer locally, sends it the session as OpenTelemetry
      spans, and the session's turns, model calls and tool calls are seen in the viewer; nothing stays running
      after the command ends.
- [x] Step 5: `.mcp.json` and each other harness configuration in the repository that takes an MCP server (such
      as `.codex/config.toml`) start the server, and a session of each lists its tools.

[Closure evidence](history/2026-12-04-closure.md) records the landed commits and scope of verification.

## Open, Benjamin's

- Who may run SQL over content, as against over metadata, is left open by
  [the MCP server decision](../../explorations/agent-metrics/decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md);
  it is the brief's "who may read content", asked when a second person joins, not at a step of this goal.

## Decisions

All in [the packet's decisions](../../explorations/agent-metrics/decisions/), one file each. This goal rests on:

- [the MCP server is briefings and read-only SQL](../../explorations/agent-metrics/decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md):
  two kinds of tool, no writes, on the machine.
- [no standing viewer](../../explorations/agent-metrics/decisions/2026-12-03-no-standing-viewer.md): a command
  exports one session into a local viewer.
- [nothing from sessions in the public repository](../../explorations/agent-metrics/decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md):
  briefings stay on the private store.
- [four goals in order](../../explorations/agent-metrics/decisions/2026-12-03-agent-metrics-four-goals-in-order.md): this goal
  is the third, after `agent-outcomes`.
- [plain files first](../../explorations/agent-metrics/decisions/2026-12-03-plain-files-first.md): SQL reads
  partitioned Parquet on R2 with DuckDB.
- [the record is files on R2](../../explorations/agent-metrics/decisions/2026-12-03-the-record-is-files-on-r2.md):
  any engine reads the open-format files.
- [an ingest Worker is the way in](../../explorations/agent-metrics/decisions/2026-12-03-an-ingest-worker-is-the-way-in.md):
  how a reader is let in stays open.
- [enrolled repositories only](../../explorations/agent-metrics/decisions/2026-12-03-enrolled-repositories-only.md):
  nothing outside the enrolled list is served.
- [held up is rework within thirty days](../../explorations/agent-metrics/decisions/2026-12-03-held-up-is-rework-within-thirty-days.md):
  measured before any briefing shows it.
- [built here, liftable](../../explorations/agent-metrics/decisions/2026-12-03-built-here-liftable.md): nothing
  inventory-specific in the server or briefings.
- [the brief matches](../../explorations/agent-metrics/decisions/2026-12-03-the-brief-matches.md): seeded only,
  started by the enrolled-machine decision below.
- [enrolled machine only](decisions/2026-12-03-enrolled-machine-only.md): step 1 serves read-only SQL through the local
  MCP server on an enrolled machine.
- [launch local host](decisions/2026-12-03-launch-local-host.md): the CLI launches the host as a process, and a read-only
  machine credential limits it to repository-scoped R2 snapshots.
- [start viewer only](decisions/2026-12-03-start-viewer-only.md): step 4 can proceed from the landed agent-record rebuild.

A step that meets a new question writes it there.

Opened from [the packet brief](../../explorations/agent-metrics/BRIEF.md). The MCP server of briefings and read-only SQL, and a session exported to a viewer. Waits on: `agent-outcomes` 5.
