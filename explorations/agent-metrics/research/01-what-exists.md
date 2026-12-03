---
type: Research
title: What exists
description: beep-effect's ai-metrics system as built and what became of it, the data each harness leaves on one machine, the agent evidence this repository already holds, and what the DuckDB and Phoenix checkouts show.
from: explorations/agent-metrics
---

# What exists

Read on 2026-12-03 by eight read-only readers (Claude Opus 5.5), one per subject: this repository on `main` at
`450432ab0`, beep-effect at `b6a41e356fb`, DuckDB at `b44c66e0d55` (a 2.1.0 development build; 2.0.1 is the
newest tag) and Phoenix at `7f907c2522` (`arize-phoenix` 22.1.0). The harness census read layout, counts and key
names only, never message content. Nothing here was re-run by a second reader; each claim rests on the path
beside it.

## beep-effect's system

`packages/tooling/library/ai-metrics` (`@beep/repo-ai-metrics`) is about 51,000 lines in some 75 modules. It
holds two storage generations at once, and three stores carry overlapping state.

| Store | What it holds | Where |
| --- | --- | --- |
| DuckDB, "derived" | 13 `ai_metrics_*` tables: ingest runs, source files, sessions, turns (one row a transcript line), thin model-call and tool-invocation stubs, outcome labels, benchmark cases and runs, scorecards | `src/derived-storage.ts:108-257` |
| SQLite, "observation journal" | intake pages, cursors, native OTLP events and receipts, a delivery ledger; mostly opaque JSON payloads with a digest | `src/transcript-intake.ts:386-437`, `src/delivery-ledger.ts:259-274` |
| JSON files, "telemetry-v2" | content-addressed flight records, ingest manifests, session leases | `src/telemetry-v2-store.ts` |
| NDJSON, hook pulses | one line a hook event (tool use, permission request, stop), ids hashed | `src/hook-pulse.ts` |
| Phoenix 15.5 on dankserver | spans sent from DuckDB's turns; datasets, experiments, annotations | `packages/tooling/infra/infra-hosts`, `src/otlp.ts` |

- **Only two harnesses are parsed**: Codex (`~/.codex/sessions/**/*.jsonl`) and Claude Code
  (`~/.claude/projects/**/*.jsonl`). The attribution vocabulary names nine harnesses and six providers
  (`AiMetrics.instruments.ts:47-243`); the parsers do not reach them.
- **Content is refused by design.** Paths, session ids and working directories are hashed with a salt
  (`privacy.ts`); the October decision was "privacy by unrepresentability", no field able to hold content.
- **The two drivers are not the coupling.** `Phoenix` is a ten-method service over the vendor's client
  (`packages/drivers/phoenix/src/Phoenix.service.ts:116-136`); `DuckDb` is a small query service. The coupling is
  in the callers: eleven ai-metrics modules write DuckDB SQL by hand (`COPY ... TO (FORMAT parquet)`, `ATTACH ...
  (READ_ONLY)`, an export watermark column on the turns table), and the eval code speaks Phoenix's dataset and
  experiment selectors. A tool type names Phoenix, Langfuse, Opik and PostHog; only Phoenix has a driver.
- **Data flows one way**: DuckDB is upstream and Phoenix is a viewer, an eval store and a read-back target.
  Nothing returns from Phoenix.

### What became of it

From the goals and explorations that built it (most now archive tombstones):

- **What lasted is two cheap local mechanisms.** The transcript census (`bun run beep ai-metrics census`,
  aggregates only) produced numbers that led to changes: verification is 19.9% of turns, and a verdict costs 1.24
  turns. The hook pulses measured waits on a human: 80 questions, median 37.5 s, 95th percentile 22 min 41 s.
- **Phoenix's sessions, annotations, datasets and experiments went "largely unused"** (the rebuild's brief).
  Its GraphQL and time-filtered REST span queries hang at volume, so it never served as a store an agent could
  query. Draining a 166,000-turn backlog overflowed its 20,000-span queue while its health check stayed green.
- **No outcome data was ever collected.** The replay-eval suite and the paired experiments were designed and
  never run. Every improvement loop stopped before its experiment step, except where one metric was cheap and
  local (wait time).
- **It stopped silently for about a month** (raw capture on June 8, DuckDB on June 15, the last trace July 1):
  nothing ran it on a timer.
- **The October rebuild produced almost no live collection.** The enrollment goal spent its time on delivery
  proofs and paused with all eight harness routes "Unknown" (`goals/harness-telemetry-enrollment/research/COVERAGE.md`).
- **It assumes one person**: one workstation's store, a salt per host, a census of local transcripts only.
  22 GB of raw data is kept encrypted on that one machine.

Rules its reflections say are worth keeping: refuse to guess attribution; an outcome never defaults to success,
it stays unknown; list-price estimates, subscription use and real spend are three numbers; elapsed time is not
summed span time; deduplicate on stable ids, never on timestamps; mark the sessions that work on the metrics
system itself and leave them out of baselines; a sender that has stalled must be visible. Rules to drop: receipt
ceremony before any data flows, and a gate that wants every harness qualified before one is used.

## What the harnesses leave on one machine

| Harness | Where and how much | What a record carries | Native OpenTelemetry |
| --- | --- | --- | --- |
| Claude Code | `~/.claude/projects/<cwd>/<session>.jsonl`, about 28 GB; 14,514 sub-agent files; `workflows/wf_*.json` | per message: model asked and answered, effort, usage (input, output, cache read and write, thinking), cwd, branch, version, entrypoint; per session: cost by model, pull-request links, account and organization | on: metrics and traces, no logs, no content |
| Codex | `~/.codex/state_5.sqlite` (17,009 threads), `thread_history_1.sqlite` (11 GB), 1,415 JSONL rollouts | per turn: model, effort, approval and sandbox policy, token use, duration, error; git branch, commit and remote; sub-agent spawn edges | metrics only |
| Grok CLI | `~/.grok/sessions/<cwd>/<id>/`, 16 GB, 2,484 sessions | events, usage by model, and `signals.json` with some 70 keys: tool failures, agent and human lines added and reverted, commits, pull requests merged, doom-loop recoveries | none |
| T3 Code | `~/.t3/userdata/statev2.sqlite`, 7.6 GB | runs by provider, turns with token use, sub-agents with parent, and each provider's own thread id | on: traces, metrics, logs |
| Junie | `~/.junie/sessions/`, 811 | older sessions: events and token use; recent ones: a Markdown transcript and settings only | none |
| Cursor | `~/.cursor/projects/*/agent-transcripts` | role and content, no time, model or tokens; a database of AI and human lines per commit | none |
| Antigravity, OpenCode | small SQLite databases | conversations and parents | none |

- **No id is shared across harnesses.** T3's tables, which map a thread to its provider's thread id, are the only
  crosswalk. A Claude run started from T3 is recorded by T3, by Claude Code and perhaps by the proxy: three
  records of one run.
- **A model name is not what it seems.** A Claude Code transcript routed through the proxy names the proxy's
  model; a sub-agent's `meta.json` says `opus` while its lines say `claude-opus-5-5`.
- **Formats move.** Codex's activity is now mostly in SQLite; Junie stopped writing token data. A parser is a
  thing that breaks.
- **The proxy keeps no per-request record** (`logging-to-file: false`), so which upstream model served a call
  is not written anywhere.

## What this repository already holds

Nothing here records agents; `@beep/observability` and the goals `rich-telemetry` and `failures-said` are the
product's telemetry. But agent evidence already accumulates:

- **Pull-request provenance.** `bun run beep pr open` writes a footer naming the sessions; the schemas that read
  Claude Code, Codex and T3 session sources are the only harness-reading code here
  (`packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts`). They refuse a session's first prompt
  on purpose.
- **Decisions.** 590 files, each saying in prose whether Benjamin agreed with the agent's recommendation. The
  structured `chose:` and `recommended:` fields are decided (`goals/decisions-frozen`) and not yet built.
- **CI.** Every job uploads `.turbo/runs/*.json`; per-package law ledgers are a quality series in git.
- **Quality-loop rounds and Traits checks** (found, confirmed, fixed, held; 1,104 spans of judgements) are
  git-ignored and die with their worktree. The loop's driver was never committed.
- **Hooks** run a `beep hook` command on every Bash, Edit and Write in Claude Code and record nothing.
- **An exploration's own runs** (provider, effort, frame, command line, judges) are prose tables in a report.

What a package here must obey: commands only, a package made by `bun run beep create-package`, schema first,
Effect 4. DuckDB does not run in a Worker, so a DuckDB reader sits beside the Cloudflare stack.

## What the two checkouts show

**DuckDB.** One file takes one writing process (`src/common/local_file_system.cpp:330-376`); several machines
need files on object storage (`httpfs`), DuckLake (Parquet plus a catalog database) or one server through the new
`quack` extension, whose authorization is a token and nothing more that the tree shows. A newer engine's file
does not open in an older one, so a team pins a version. The shell changes its output when it detects an agent
(`tools/shell/shell.cpp:3461-3472`). The Node and Bun clients are not in the tree and were not checked.

**Phoenix.** SQLite or Postgres under 66 tables. A coding session is a trace per turn under a session id, a
sub-agent is a nested span, and nothing links one session to another. The person who ran an agent is a JSON
attribute with no index; harness, repository and branch have no columns. Cost comes from a list-price table, so a
subscription or a proxy model name has none. There is no bulk export; retention deletes whole traces. It does
ship an MCP server (every REST route as a tool, plus read-only SQL over its own tables), roles for the whole
instance, and annotations an agent may write. Its Elastic License 2.0 allows a team's own use and forbids
offering it to others as a hosted service.

## Not done

- No number was counted twice by different readers.
- beep-effect's archived packets (`beep-effect-goals-archive`) were not read, only what is on its `main`.
- The collector on dankserver (`:8448`) is not defined in either repository and was not inspected.
