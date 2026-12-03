---
type: Research
title: The ADHD run
description: "Six lanes on six providers wrote 36 ideas, three judges on three providers scored them all, 22 were flagged as traps, and four directions were deepened and attacked against the real repository: coverage and the raw record held with amendments, and outcomes and briefings did not hold as sketched."
from: explorations/agent-metrics
---

# The ADHD run

An `/adhd` run over the agent-metrics problem, on a mix of providers. This is its output in the skill's shape: the
brief, the wide set by cluster with each idea's scores, the traps, and four directions deepened and attacked.

## Brief

**The problem given to every lane.** Design a metrics and eval system for a small team that builds a TypeScript
monorepo almost entirely through coding agents, on many harnesses and providers at once. It has two halves: the
model (how sessions, turns, tool calls, sub-agents, cost, outcomes and packet work are recorded, neutral to harness
and provider) and the loop (how the evidence makes agents better here: an MCP server, an agent that acts on the
data now and then, and a harness that improves from data, evals and CI). The lanes were told what the predecessor
left (a census and hook pulses lasted; no outcome data was ever collected; a month of silent stop) and the four
answered decisions: whole sessions are shared after secrets are stripped on the machine, the record is open files
on R2, every record carries a person, a machine and an account, and it is built here with nothing specific to this
repository in the model. Each lane was told to write ideas, not to judge them.

**The lanes.** Six lanes, each alone under one frame, six ideas each, 36 in all. No lane saw another's ideas.

| Lane | Provider and effort | Route | Frame | Ideas |
| --- | --- | --- | --- | --- |
| muse | Muse Wonder 1.0, xhigh | `muse exec` (T3 could not start it) | Biology | 6 |
| grok | Grok 4.7, xhigh | Native Grok CLI | Inversion | 6 |
| astra | GPT-6.2 Astra, high | T3 | Remove the load-bearing assumption | 6 |
| fable | Claude Fable 5.2, high | T3 | 3am on-call | 6 |
| gemini | Gemini 4 Neon, xhigh | Antigravity's `agy` CLI | Zero budget, one hour | 6 |
| kimi | Kimi K3, max thinking | T3 | A competitor trying to break it | 6 |

**The focus.** Three judges on three providers each scored all 36 ideas 0 to 10 on novelty (N), viability (V) and
fit (F), each with one lens: GPT-6.2 Astra high as the builder, Muse Wonder 1.0 high as the daily reader, and
Claude Opus 5.5 as the sceptic. The number kept is the median of the three. The weighted score is 0.35 N + 0.40 V
+ 0.25 F. An idea is a trap when at least two of the three judges flagged it. Clustering, the deepening and the
attacks were Claude Opus 5.5. Each attack read the real repository and the data on one machine, and measured.

Four directions were deepened, not three, because four lanes reached the raw-record direction on their own
(fable-1, kimi-2, gemini-1, muse-1). One trap was carried on: fable-5 (a dated prediction with each harness change)
went into the briefings direction although two judges flagged it, and the attack then cut it down to opt-in.

## The wide set

Each row: the idea, then novelty, viability, fit and the weighted score. **Trap** marks the 22 flagged ideas.

### Can the numbers be believed: declare the gaps, flag the gamed signals

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **astra-3** Each adapter says what it could and could not observe, so missing data is never read as zero. | 6 | 8 | 9 | **7.55** |
| **gemini-3** Each pull request's CI checks that the footer's session reached R2, and marks the PR when it is missing or stale. | 6 | 8 | 7 | 7.05 |
| **kimi-3** Finding, confirming and fixing a review item must be done by different identities; a self-confirmed step is flagged. | 6 | 7 | 7 | 6.65 |
| **grok-6** Judge the loop only by how fast the record's gaps shrink. **Trap** | 6 | 7 | 5 | 6.15 |
| **fable-4** A daily scripted test task through every harness route gives each route a measured coverage grade. **Trap** | 6 | 5 | 8 | 6.10 |
| **kimi-6** Track how often the human agrees with each agent as a sign of flattery, and re-check a sample. **Trap** | 7 | 5 | 6 | 5.95 |

### Keep what the harness wrote; everything parsed is rebuildable

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-1** The record is the harness's own redacted bytes on R2; tables are rebuilt by versioned parsers; an unreadable file is a counted "unread" row. | 5 | 8 | 9 | **7.20** |
| **kimi-2** Raw redacted bytes are the record and each parsed field carries its parser version, so a format change shows as lost coverage. | 5 | 8 | 9 | **7.20** |
| **muse-1** A transcript that never changes, plus labels added later that change how it is replayed. **Trap** | 7 | 4 | 5 | 5.30 |
| **muse-2** Store ratios per tool call as a harness fingerprint, not raw counts. **Trap** | 6 | 3 | 3 | 4.05 |

`fable-1` and `kimi-2` are one idea. Both drew one flag: private-format bytes as the record sit badly with the
open-format decision unless they are an archive under an open record.

### One run seen by several recorders: how copies are tied together

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-2** Each recorder's account of a run (orchestrator, harness, proxy) is its own row; "same run" is a separate claim that can be withdrawn. | 6 | 7 | 9 | **7.15** |
| **astra-2** No single official trace; each observer files its own claim about the same action. | 7 | 6 | 9 | 7.10 |
| **kimi-1** One official run plus append-only "this copy is that run" claims with evidence. | 6 | 6 | 8 | 6.50 |
| **gemini-1** A launcher wrapper on every harness passes a run id down and uploads the raw transcript. **Trap** | 5 | 4 | 6 | 4.85 |
| **grok-1** Keep the three copies unreconciled and store only the fields where they differ. **Trap** | 5 | 3 | 3 | 3.70 |

`fable-2`, `astra-2` and `kimi-1` are one idea. `gemini-1` is the opposite route: one id stamped at launch.

### What the record hangs on: outcomes and units of work

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-3** The merged commit is the root; CI writes the outcome rows; sessions attach by the PR footer; sessions with no commit are named orphans. | 6 | 8 | 9 | **7.55** |
| **gemini-2** On merge, turn git and PR facts into generic (subject, metric, value, tags) rows. **Trap** | 3 | 7 | 8 | 5.85 |
| **astra-1** Drop the session as the unit; give each open question or promised change an id that survives handoffs. **Trap** | 7 | 4 | 7 | 5.80 |
| **muse-3** Model sub-agent trees as token flows that merge and get pruned. **Trap** | 7 | 3 | 4 | 4.65 |
| **grok-2** Key every row by packet step, with an empty session for each step whose footer names no agent. **Trap** | 5 | 4 | 5 | 4.60 |
| **grok-3** A merge is the row where disagreement, held findings, revert and suppression are all empty. **Trap** | 5 | 3 | 2 | 3.45 |

`fable-3` and `gemini-2` are one idea, typed in the first and generic in the second.

### Bring past failures to the agent at work

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **fable-6** The MCP server hands out prebuilt briefing files per package and skill, stamped with build date and unseen routes. | 6 | 9 | 8 | **7.70** |
| **gemini-4** A one-tool MCP server returns the five latest reverts, CI failures, holds and overruled decisions on the files in play. | 5 | 8 | 9 | 7.20 |
| **astra-4** An MCP query returns the smallest earlier change that passed checks and was later reverted for the same reason. | 8 | 5 | 8 | 6.80 |
| **grok-5** A hook blocks the first write until it has inserted one earlier reverted session of the same kind. **Trap** | 7 | 4 | 6 | 5.55 |
| **kimi-4** The MCP server shows each agent only a rotating sample of its measures. **Trap** | 7 | 3 | 3 | 4.40 |

`gemini-4` and `astra-4` are the same query; `fable-6` delivers it as files, `grok-5` through a blocking hook.

### Turn failures into tests or checks

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **grok-4** The scheduled agent's only output is one failing replay test cut from a reverted session, committed beside the skill it used. | 7 | 6 | 8 | 6.85 |
| **astra-5** Replay a past decision as a blind choice at the commit where it was made. **Trap** | 8 | 6 | 6 | 6.70 |
| **gemini-6** After three similar failures the agent writes a hook or lint rule, not prompt text. **Trap** | 6 | 5 | 7 | 5.85 |
| **muse-4** Allow skill or prompt edits only once the same finding repeats enough times in one package. **Trap** | 5 | 5 | 6 | 5.25 |

### Prove or undo a harness change

| Idea | N | V | F | Score |
| --- | --- | --- | --- | --- |
| **kimi-5** Every harness change the improvement agent makes ships as a PR with its evidence, reviewed and reverted like any work. | 4 | 9 | 9 | 7.25 |
| **fable-5** Every rule, skill, hook or prompt change ships with a dated prediction; missed or unsettled ones are reverted. **Trap** | 8 | 6 | 8 | 7.20 |
| **astra-6** Now and then run one goal step with a single rule withheld. **Trap** | 7 | 4 | 7 | 5.80 |
| **gemini-5** Harness edits go in an experiments folder, split control and treatment by run id parity, decide after ten PRs. **Trap** | 7 | 4 | 6 | 5.55 |
| **muse-5** Each night, delete rules, hooks and skills that never fired near an outcome. **Trap** | 6 | 3 | 5 | 4.55 |
| **muse-6** A failed goal packet quarantines its package and harness route until a retest passes. **Trap** | 6 | 3 | 4 | 4.30 |

`kimi-5` and `fable-5` both send harness edits through PRs with evidence; `gemini-5` and `astra-6` are one
controlled trial, and `muse-5` is `astra-6` turned into deletion.

## The traps

22 of 36. The reasons the judges gave fall into five.

- **It reads noise or missing data as a verdict.** `fable-5` (an unsettled prediction triggers a revert),
  `fable-4` (a probe fails for reasons that have nothing to do with collection), `astra-6` (one pair of runs per
  rule), `gemini-5` (ten PRs split by parity, mixed up with the kind of task).
- **It scores a stand-in that can be gamed.** `grok-6` (gap counts zeroed by back-filling), `kimi-6` (agreement
  rate invites contrarian agents), `astra-5` (matching the human's past choice, right or wrong), `kimi-4` (hidden
  measures blind the team too).
- **It loses real evidence or makes up evidence.** `grok-1` (drops the core the copies agree on), `muse-2` (ratios
  that cannot be rebuilt), `grok-2` and `grok-3` (empty rows read as success), `muse-3` (flows no harness records),
  `gemini-2` (untyped rows flatten what a review or a decision means).
- **It blocks or deletes good work.** `muse-5` (prunes the rules that prevent rare failures), `muse-6` (quarantines
  a package after one failure), `grok-5` (blocks every session's first write), `gemini-6` (brittle lint from three
  verdicts), `muse-4` (a severe lesson waits for repeats).
- **It needs upkeep nobody will do, the predecessor's failure.** `astra-1` (a hand-kept ledger of promise ids),
  `gemini-1` (launcher wrappers that IDE, remote and proxy launches bypass), `muse-1` (new words for plain labels).

Seven ideas drew one flag each and are not traps by the rule: `fable-3`, `fable-1`, `kimi-2`, `gemini-3`, `kimi-3`,
`grok-4` and `astra-4`.

## The four directions, deepened and attacked

Each sketch was written by one agent and then attacked by another that read the repository and the harness files
on this machine. Two hold with amendments (coverage and the raw record). Two did not hold as sketched (outcomes and
briefings) and are reported as amended. The attacks' numbers are kept, since most are facts about `main` and the
machine that [report 01](01-what-exists.md) did not have. Each attack sampled its own window, so their counts
differ slightly.

### 1. Briefings: the MCP server serves stamped files, never a live query (fable-6, with fable-5, gemini-4, grok-4)

**Sketch.** A timer command, `bun run beep agent-metrics brief`, writes one small JSON briefing per package, skill
and packet kind to R2, with a stamp: when it was built, the newest session seen per route, and the routes it could
not see. The MCP server only hands back the latest file, so it can be stale but never wrong. `beep pr open` adds a
`briefings:` line to the footer. "Scars" are records of a merged change that a later event marked: a revert, a
`fix:` PR on the same files within 14 days, a quality-loop hold, or a decision taken against the recommendation.
The same job cuts a replay fixture from the scarred session and opens it as a draft PR under a skill's `evals/`.
Every harness change must ship a `predictions/<date>-<slug>.md` that the job settles as kept, missed or unsettled.

**Load-bearing risk.** The precision of the scar link. Main has one commit titled `revert:` (`459b89103`), so real
scars must come from inferred links, and a false scar teaches agents superstition with the authority of data.

**First step.** A read-only `scars` subcommand next to `Reverts.task.ts`, with a `Scar` schema, that prints the
candidate scars over main's history; then hand-label 30 to get a precision number.

**What the attack found.** It does not hold as sketched.

- The scar link is noise, measured. Main's whole PR history is 10.1 days (814 merges since PR #2 on 2026-11-18), so
  a 14-day window is longer than the history. The rule gives 3,939 candidate pairs and marks 509 of 814 PRs (63%)
  as scarred; without shared and generated files, 451 (55%); even non-test `.ts` within 24 h marks 249 PRs, and 96
  fixes match more than one earlier PR. The median PR touches 9 files, the 90th percentile 52.
- `revertedFiles` catches a stale branch putting back an old copy of a file. When it fires, the landed change was
  right, so reusing it as a scar detector marks the wrong change. Its refusals are recorded nowhere
  (`Pr.task.ts:279` returns an error and keeps nothing), and `--revert` does not appear in the footer.
- Overrides are thin: 6 decision files say "chose against", plus 9 such lines in frozen logs, against 343 that say
  "recommended the same".
- The footer cannot carry the join. `Harness` allows only `claude-code`, `codex` and `unknown`; 499 merged-PR
  footers name 478 Claude Code sessions and 21 Codex ones, and only the owning session. The routes `blindRoutes`
  is about never appear. The footer is re-stamped on every push, so a `briefings:` line keeps only its last value.
- `.turbo/runs/*.json` holds task times and cache results, not which checks gated the merge, and lives only as a
  90-day Actions artifact.
- The repository is public. A "redacted prefix" committed under a skill's `evals/` publishes transcript content,
  and at the measured scar rate an unattended job would flood the queue with draft PRs, each starting CI.
- At 155 of 814 merged PRs touching `.claude/`, `CLAUDE.md`, `AGENTS.md`, `docs/standards/` or traits (about 15
  a day), one change's effect cannot be separated from the others. Most predictions would end unsettled, and
  "extended once, never reverted" turns the ledger into permanent paperwork.
- It repeats beep-effect's `OutcomeLabel{followUpFix, ...}`, a hand label that never collected data, and the timer
  on one machine can stop with nobody told.

**Amended.** Keep the stamped files and the server that never queries live. A heartbeat object, read by something
that is not an agent, raises a stale build. Which briefings a session read is taken afterwards from the
transcript's tool calls, through the readers `SessionSources` already has. Briefings carry only explicitly linked
events, shown as dated events: a PR merged with `--revert` once `pr open` records what it undoes, a "chose against"
decision once the `chose:` and `recommended:` fields exist, a quality-loop hold. Inferred links wait for a measured
precision above a bar Benjamin sets. Replay fixtures are candidates on the team's R2, promoted by a person.
Predictions are opt-in, for a change that names a metric and a mechanism, and close as "unmeasurable" at the
deadline.

### 2. Coverage: silence is never zero (astra-3, with gemini-3)

**Sketch.** Every adapter run writes a `ScanReceipt` to R2, keyed by person, machine, account, harness, store,
adapter version and interval, with a fingerprint of the source taken without parsing. Each session field is an
`Observed<A>`: present, absent in the source, unsupported by the adapter, or redacted; nothing defaults to 0. An
enrollment command writes an `Expectation` per machine and harness with a cadence, and Gap rows are expected
intervals minus receipts. In CI, a neutral check gives each session named in a footer a verdict: arrived, pending,
missing or uncovered.

**Load-bearing risk.** A false "idle": after a format change an adapter parses zero sessions and honestly reports
"covered, nothing happened". The fingerprint must be separate from the parser, so that "source moved, yield fell"
is its own `parseGap` verdict.

**First step.** Schemas before any adapter: `Observed<A>`, `ScanReceipt`, `Expectation`, and a pure
`coverageOf` tested on three real fixtures (a Junie session with no tokens, an idle Grok store, a missing receipt).

**What the attack found.** It holds, amended.

- The probe is pointed at the wrong unit. The sketch assumed four PRs a day; there were 837 from 2026-11-23 to
  2026-12-03, 93 a day and up to 232. 723 carry a footer, naming only 110 distinct sessions.
- At CI time nearly every verdict would be `pending`: the median PR merges 14.5 min after it opens (p90 76 min),
  while a session's PRs span a median of 1.2 h and up to 96.5 h.
- 721 of 723 footers name exactly one session, the opener: 683 Claude Code, 42 Codex, no other harness. Sub-agents
  (14,514 sub-agent files under `~/.claude/projects`) and delegated lanes are never named.
- `keyOf` is private and prefers `t3:<threadId>`; 617 of 725 footer lines entered through T3, so matching a receipt
  needs T3's crosswalk, itself a store to cover. The liftable model package cannot import the tooling CLI.
- A SQLite store never reads idle by bytes or mtime: `thread_history_1.sqlite` (10.9 GB), `statev2.sqlite`
  (8.1 GB) and Codex's log database change every few seconds with no new session. 895 of 1,415 Codex rollouts
  share an mtime of 2026-11-29, a bulk rewrite that would hide a real format change.
- A store names no single account: Claude Code puts the account on each line, and Codex, Grok and Junie name none.
- The proxy logs nothing (`logging-to-file: false`), so its Gap never clears and teaches readers to ignore Gaps.
- It mostly rebuilds beep-effect's `ObservationCoverageInput` and `ObservationSourceHealth`, which ended with every
  route "Unknown, receipt required"; report 01 lists "receipt ceremony before any data flows" as a rule to drop.
- The repository is public: a check posting `uncovered: <machine> × <harness>` publishes the machine inventory.
- What passes: a stat-only fingerprint of 16,722 Claude JSONL files (28 GB) took 4.7 s, and Grok (2,488 sessions,
  3 touched since 2026-12-01) shows a clean idle signal. Idle works for JSONL stores and fails for SQLite ones.
  Junie's absence is larger than sketched (534 of 810 sessions have no `events.jsonl`), and Cursor does have time.

**Amended.** Coverage is a byproduct of shipping data, not a gate before it. The first adapter (Claude Code JSONL)
writes sessions and a receipt in one run. The receipt has no account key, and carries parse yield and a high-water
mark that suits the store: stat-only for JSONL, a read-only `max(rowid)` or `PRAGMA data_version` for SQLite,
itself a versioned probe with a fixture test. A store with no source is declared `unobservable` once.
`Observed<A>` wraps session-level fields. A scheduled GitHub workflow checks liveness off the machine and raises a
private alert. A post-merge reconciler writes `PullRequestLink` rows once receipts land, said to cover only Claude
Code and Codex sessions that opened a PR. Port beep-effect's shapes before writing new ones.

Note: a later decision replaced the scheduled GitHub workflow. Liveness is checked by the ingest Worker's daily
cron, with no credential in the public repository's Actions ([the ingest Worker watches for
silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md)).

### 3. Outcomes: the merged commit is the root (fable-3, with kimi-5 and kimi-3)

**Sketch.** CI writes `outcome/commit` keyed by (repo, merge sha) on `push` to `main`, with `pr`, `session_link`
(from the provenance footer), `outcome/revert` (from `Reverts.rules.ts`) and `review_finding` rows with found_by,
confirmed_by and fixed_by. Sessions with no link are named orphans with a reason. The improvement agent has no
write path of its own: it opens PRs labelled `actor: loop`.

**Load-bearing risk.** Attribution coverage: the footer names only the session that ran `beep pr open`, and it is
a claim the agent writes.

**First step.** `beep outcomes record --sha <merge sha>`, schema first, printing rows as JSONL over the last 50
merged PRs to measure footer coverage, with no R2 write.

**What the attack found.** It does not hold as sketched.

- A `push: main` job would miss most commits: of the last 100 push runs on main, 84 were cancelled by the
  concurrency group (`ci.yml:21-23`), 4 failed and 11 succeeded. The last 100 PRs merged in 4 h 41 min.
- `Reverts.rules.ts` is a guard before a PR opens, not a detector after a merge. Explicit reverts are 2 among
  about 1,130 first-parent commits since 2026-11-01 by a wide search, and one commit is titled `revert:`
  (`459b89103`), so a revert column is close to all zeros.
- GitHub has no review rounds to read: five sampled PRs have 0 reviews and 0 threads, and comments come from bots.
  The quality-loop rounds are git-ignored and die with their worktree.
- The footer names one session per PR, and it is always the opener: 100 of the last 100 merged PRs have one
  session with `role: opened` and none `pushed`, though PRs show 7 to 18 force-pushes. They name 41 sessions; one
  opened 22 PRs. That is credit to the orchestrator.
- The footer's harness list has three values (`claude-code`, `codex`, `unknown`), so six harnesses can never
  appear, and the 112 sub-agent transcripts under the 39 resolvable sessions are not linked.
- `threadId` is on 44 of 100 footers though 91 entered through T3.
- The footer has no commit sha, person, machine or account, which the team-shaped decision requires; the GitHub
  author is the same account on 100 of 100. `actor: loop` needs a footer schema v2, and any later body edit can
  change the footer after merge.
- Turbo summaries expire after 90 days, and CI has no R2 credential; adding one is Benjamin's call. (Later
  decided: CI holds its own token for an ingest Worker, never a bucket key; see [an ingest Worker is the way
  in](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md).)

**Amended.** Keep outcomes as the root, from what the repository can supply. An idempotent sweep,
`beep outcomes record --since <last sha>`, walks first-parent main from a watermark on R2, in its own workflow on
`push: main` plus a schedule, so a gap closes on the next run. Footer sessions are claims, never credit for
authorship; a machine-side join (session tree, T3 crosswalk, git facts) links them with a confidence and a reason,
and coverage is reported first. Reverts give way to an aftermath sweep: explicit reverts, later commits that
rewrite the merge's lines, red main runs. Review findings wait until the loop commits its rounds somewhere durable.
Loop changes go through `beep pr open` with a footer v2 that the command fills (actor, person, machine, account).
Research sessions link to decision and report files by path as outcomes that are not commits.

Note: a sweep in a GitHub workflow would need a way to write to R2 from the public repository's Actions. A later
decision gives each writer, CI included, its own token for an ingest Worker, not a bucket key ([an ingest Worker
is the way in](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md)); where the sweep runs is not decided.

### 4. The raw record: harness bytes kept, tables rebuilt, copies tied by claims (fable-1, kimi-2, fable-2)

**Sketch.** One command per machine on a user timer reads each harness from where it stopped (JSONL by byte offset,
SQLite as changed rows exported to JSONL), strips secrets, and writes zstd segments to R2 keyed by sha256, with a
`capture_manifest` row per segment. Every table is rebuilt by a versioned parser. The first table is `witness`, one
row per observer's account of a run (orchestrator, harness, proxy). A `coverage` table counts bytes read and not
read. `same_run_claim` holds "these two are one run" with its rule and evidence, and can be withdrawn.

**Load-bearing risk.** Redaction. A missed secret is kept for good in storage the team reads, and erasing it must
not break what points at the segment's hash.

**First step.** Schemas `CaptureManifest`, `Witness` and `SameRunClaim`, then `capture --dry-run` for Claude Code
and Codex into a local folder standing in for R2, with nothing redacted, uploaded or parsed.

**What the attack found.** It holds, amended.

- The first step names the wrong Codex source: turns and items are in `thread_history_1.sqlite` (10.9 GB, 53,519
  turns), not `state_5.sqlite` (588 MB of thread metadata).
- Codex JSONL is not durable: 17,011 threads go back to 2025-09-20, but only 1,415 rollout files exist, all
  modified since 2026-11-26. Codex migrates them into SQLite, so one turn is captured twice under two hashes.
- Row-change capture misses deletions. T3 compacts its database (`orchestration_v2_events` has 0 rows, the legacy
  table 265,128), and hashing 617,041 rows (3.1 GB) each run is costly. Cursors belong on the harness's own change
  columns.
- "Every table" takes in T3's auth tables (client IP, user agent, key thumbprint) and search shadow tables.
- Shredding a segment's key cannot be followed by "capture again" once Codex or T3 has dropped the source, and
  keys kept in the same bucket protect nothing.
- File-name-only counts found secret-shaped strings already: 13 files with `sk-ant-`, 11 with `ghp_`, 27 with
  `AKIA`, 1 with a 1Password service-account token. The first backfill is about 87 GB.
- Witnesses keyed by path multiply: a sync timer copies each Claude Desktop summary into every account folder
  (7,150 files, 715 names), so a path key gives 10 witnesses per session, 9 with the wrong account.
- Grok rewrites `signals.json`, `summary.json` and `usage.json` whole (18,710 `.json` files); an offset cursor
  misreads.
- Pairwise claims cannot express nested grains (proxy request, session, thread, T3 run and attempt). The only
  strong rule, T3's crosswalk, has 669 rows against 17,011 Codex threads and 16,730 Claude JSONL files.
- The proxy logs nothing, and request logging would be a fourth unredacted copy of content.
- beep-effect's `transcript-page.ts` (offset cursors with replace and truncate anchors), `privacy.ts` and this
  repository's `SessionSources.service.ts` already do much of this.
- The heartbeat dies with the capture, and a timer running from a checkout runs whatever branch is there. A parser
  with a catch-all column reports full coverage while reading nothing, and footer claims are agent-written.

**Amended.** The harness's own bytes, secret-stripped on the machine, stay the record; tables stay versioned
rebuilds; witnesses stay separate and "same run" stays a claim. Each source declares how it is captured (offset
with anchors lifted from `transcript-page.ts`, whole-file snapshots for rewritten files, a change-column cursor and
tombstones for SQLite) and the tables it reads, with auth, device and search tables left out by name. A witness is
keyed by the harness's native id, and the account is read from inside the record. A claim carries a relation kind
(same, part-of, spawned-by), a versioned rule and a source with a trust tier. No upload before the redactor passes
the census of secrets already found; keys live outside the bucket, and shredding is logged as permanent loss where
the source is gone. Freshness is checked off the machine, and capture runs from a pinned, built CLI. The proxy
witness waits until the proxy can log metadata only.

Note: a later decision replaced the keys held outside the bucket. Nothing is encrypted per segment; an erase
command deletes a session or a secret through the Worker and leaves a tombstone ([kept and erased by
command](../decisions/2026-12-03-kept-and-erased-by-command.md)).

## What the run changes

- **The footer is weaker than every sketch assumed.** Three of four attacks broke on it: one session per PR, always
  the opener, a harness list of three, no sha, person, machine or account. Every outcome join needs a footer v2
  that the command fills, or a machine-side join, and footer claims are a lower trust tier.
- **Liveness is checked off the machine.** All four attacks reached the same place: a heartbeat written by the
  timer that stops tells nobody. The repository already runs scheduled workflows that could read R2. (Later
  decided otherwise: the ingest Worker's daily cron watches, with no credential in Actions; see [the ingest
  Worker watches for silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md).)
- **Data first, coverage as its byproduct.** Two attacks pointed at beep-effect's coverage and cursor code and at
  the predecessor's ending ("Unknown, receipt required"). Lift the shapes; drop the ceremony before data flows.
- **Outcome signals here are thin and explicit links are the honest ones.** One commit on main titled `revert:`
  (`459b89103`) and two revert commits by a wider search since 2026-11-01, 6 "chose against" files, and an
  inferred fix window that marks over half the PRs in main's pull-request history of about ten days. Churn on the
  merge's own lines and red main runs are the candidates for "held up".
- **The repository is public.** That rules out per-PR coverage comments and committed replay fixtures, and makes
  any R2 secret in Actions a decision. (Later decided: no R2 secret in Actions; writers use tokens for an ingest
  Worker, and its cron watches for silence. See [an ingest Worker is the way
  in](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md) and [the ingest Worker watches for
  silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md).)
- **Tying copies together is mostly weak rules.** The one strong crosswalk covers a few percent of runs, so claims
  need a relation kind and a trust tier before any cost query is believed.

## Decisions the run hands to Benjamin

Collected from the four attacks; the list is as the run handed it over, with the recommended option marked.
Benjamin has since answered some of them in the packet's [decisions](../decisions/). Each one a decision answers
is marked **Answered:** with its link, and says so where his answer differs from the run's recommended option. The
rest stay open; where the brief's "Deferred" names the step that asks one, that is said too.

**Briefings**

1. Whether briefings carry scars: (a, recommended) explicit links only: a `--revert` PR, a "chose against"
   decision, a loop hold; (b) inferred fix-window links too, above a measured precision bar he sets; (c) no scars,
   only stamps and counts.
   **Answered:** [the MCP server is briefings and read-only
   SQL](../decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md): explicit links only, each as a
   dated event; an inferred link stays out until its precision is measured. As recommended.
2. Whether `pr open` records what a PR undoes: (a, recommended) yes, a footer field listing reverted commits and an
   R2 event for the guard's refusals; (b) only the footer field; (c) no, leave the guard as it is.
   Open. No decision answers it, and the brief's "Deferred" does not name it.
3. Where replay fixtures live, the repository being public: (a, recommended) candidates on team R2, and a person
   promotes a fixture rewritten without session content into the skill's evals; (b) a private evals repository;
   (c) redacted prefixes committed here.
   **Answered:** [nothing from sessions in the public
   repository](../decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md): a fixture is a
   candidate on R2, not a draft pull request, and a person promotes a finding by rewriting it without session
   content; nothing goes on pull requests. As recommended.
4. How much the prediction ledger requires: (a, recommended) opt-in, for changes that name a metric and a
   mechanism, closed as "unmeasurable" at the deadline; (b) required for skills and hooks, enforced by a law in
   `bun run check`; (c) required for every harness change.
   Open. [The loop opens pull requests](../decisions/2026-12-03-the-loop-opens-pull-requests.md) has the loop's
   own pull requests state what they expect to change; a ledger for other changes is not decided. What the loop
   must show first is asked at `agent-loop` step 1.
5. How briefing reads are joined to PRs: (a, recommended) afterwards, from transcript tool calls, by the existing
   `SessionSources` readers; (b) the MCP server logs calls under an id the agent passes; (c) the agent copies the
   stamp into the footer.
   **Answered:** [the MCP server is briefings and read-only
   SQL](../decisions/2026-12-03-the-mcp-server-is-briefings-and-read-only-sql.md): which briefings a session read
   is taken afterwards from that session's own tool calls. As recommended.
6. Who is told when the briefing timer stops: (a, recommended) a heartbeat object on R2 that `bun run check` or a
   CI job turns red when stale; (b) a desktop notification on the sending machine; (c) only the stamp agents see.
   Open for the briefing build. [The ingest Worker watches for
   silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md) puts the watch for a machine's
   collector on the Worker's daily cron, with a private notice and nothing in the public repository's CI; it does
   not say whether the same cron watches the briefing build.

**Coverage**

7. Where liveness is checked from: (a, recommended) a scheduled GitHub workflow running a `beep` command against
   R2, which needs an R2 read secret in a public repository's Actions; (b) the out-of-band agent on dankserver;
   (c) a local Plasma notification only.
   **Answered:** [the ingest Worker watches for
   silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md): the ingest Worker's daily
   Cloudflare cron, not a scheduled GitHub workflow, with no secret in Actions. Against the run's recommendation.
   How the notice reaches him, and its threshold, are asked at `agent-record` step 6.
8. What happens to the pull-request link: (a, recommended) a post-merge reconciler writes `PullRequestLink` rows,
   with nothing on the PR; (b) a neutral check on each PR, mostly `pending` and public; (c) drop the link until
   outcomes are designed.
   **Answered:** [nothing from sessions in the public
   repository](../decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md): pull requests carry no
   coverage or machine notes, so the link is made after the merge, off the pull request (the brief's
   `agent-outcomes` step 4). As recommended.
9. beep-effect's coverage schemas: (a, recommended) port the shapes and leave the ceremony behind; (b) write fresh
   ones here; (c) depend on beep-effect's package.
   Open. No decision answers it; the brief's `agent-record` step 1 reads beep-effect's coverage shapes first and
   asks the package layout there.
10. How much `Observed<A>` wraps: (a, recommended) session-level settings and totals only (model, effort, tokens,
    cost, timing); (b) every turn and tool-call field; (c) none, a declared field matrix per adapter version.
    Open. [All of the data](../decisions/2026-12-03-all-of-the-data.md) settles that a run's settings are fields
    of the model and a setting a harness does not record is "unknown", never a default; how far the wrapper
    reaches is not decided.
11. Stores with no source at all, such as the proxy: (a, recommended) declared `unobservable` once, with the
    proxy's request log a separate decision; (b) a standing Gap; (c) left out of the Expectations.
    Open. Whether the proxy keeps a record of each request is in the brief's "Deferred", with no step named.
12. Whether Expectations name accounts: (a, recommended) no, receipts are keyed by store and accounts come from the
    sessions found; (b) yes, each provider account is enrolled, with upkeep whenever accounts rotate.
    **Answered:** [a person is a GitHub login](../decisions/2026-12-03-a-person-is-a-github-login.md): a person is
    their GitHub login, bound to the ingest token, and provider accounts are a separate field, as found in each
    session. As recommended.

**Outcomes**

13. Where the outcome writer runs: (a, recommended) a separate workflow sweeping from an R2 watermark on
    `push: main` plus a schedule; (b) a step inside `ci.yml`'s push run, which loses most commits; (c) a collector
    on his machine sweeping git and GitHub, which stops when the machine is off.
    Open. The brief's `agent-outcomes` step 1 makes the sweep scheduled and re-runnable from the last recorded
    commit; where it runs is not decided. Any writer reaches R2 through the ingest Worker (decision 14).
14. A write credential for R2 in CI: (a, recommended) a scoped bucket token in a protected GitHub environment such
    as `turbo-cache-write`; (b) none, CI writes artifacts and a machine-side collector copies them; (c) an R2 Data
    Catalog or Worker endpoint with its own token.
    **Answered:** [an ingest Worker is the way in](../decisions/2026-12-03-an-ingest-worker-is-the-way-in.md): CI,
    like each machine, holds its own revocable token for an ingest Worker that appends and stamps the sender, not
    a scoped bucket token in GitHub. Against the run's recommendation.
15. What counts as credit for a merged commit: (a, recommended) the footer is a claim; authorship comes from the
    machine-side session tree with confidence levels; (b) the footer's opener gets the credit; (c) no authorship
    scoring until lane-level links reach a coverage threshold he sets.
    Open. No decision answers it; the brief's sketch takes (a), and its `agent-outcomes` step 4 builds the link
    with the footer as a claim and a confidence.
16. Footer schema v2: (a, recommended) the command fills person, machine, account and actor, plus the full session
    tree it can see, in the hidden twin; (b) keep v1 and join everything machine-side; (c) add only `actor`.
    Open. Whether the footer gains the person, the machine and a mark for the loop is asked at `agent-outcomes`
    step 4. [Nothing from sessions in the public
    repository](../decisions/2026-12-03-nothing-from-sessions-in-the-public-repository.md) already rules out a
    footer line about what was collected.
17. What "held up" means after merge: (a, recommended) churn, later commits within 7 or 30 days rewriting the
    merge's lines, plus red main runs; (b) explicit reverts only; (c) follow-up `fix:` commits on the same files.
    **Answered:** [held up is rework within thirty
    days](../decisions/2026-12-03-held-up-is-rework-within-thirty-days.md): a merge is reworked when later commits
    within 30 days rewrite its lines, and marked apart when `main` went red on it; explicit reverts count too. As
    recommended, with the window set at 30 days.
18. Review-finding outcomes: (a, recommended) the quality loop writes its rounds durably (committed ledger or R2)
    before any review row exists; (b) CodeRabbit bot comments as the review signal; (c) leave review findings out
    for now.
    Open. Whether the quality loop writes its rounds where they last is asked in `agent-outcomes`, after step 5.

**The raw record**

19. Which harness tables "all of the data" covers: (a, recommended) every table that records agent behaviour, with
    auth, device, account and search shadow tables excluded by name and the exclusion recorded; (b) every table,
    leaving PII to the redactor; (c) a named list per harness that grows.
    **Answered:** [raw files are the record](../decisions/2026-12-03-raw-files-are-the-record.md): a harness
    database's sign-in, device and search-index tables are left out by name. As recommended.
20. How a redaction miss is erased: (a, recommended) a data key per segment held outside the bucket (1Password or
    a Worker secret store), with shredding recorded as permanent loss for sources already compacted; (b) no
    encryption, delete the segment and every derived row citing it; (c) a quarantine prefix for N days before
    promotion.
    **Answered:** [kept and erased by command](../decisions/2026-12-03-kept-and-erased-by-command.md): nothing
    expires; an erase command deletes a session or a secret's raw objects through the Worker, rebuilds the tables
    without them and leaves a tombstone. No key per segment. Against the run's recommendation.
21. Whether the proxy becomes a witness: (a, recommended) not in the first slice; (b) patch the vendored
    CLIProxyAPI fork to write a metadata-only request log; (c) turn on its built-in request log and redact it.
    Open. [The first slice is Claude Code alone](../decisions/2026-12-03-one-harness-end-to-end-first.md), so the
    proxy is not in it; whether the proxy keeps a record is in the brief's "Deferred", with no step named.
22. What a claim from agent-written evidence (a footer, a decision file) is worth: (a, recommended) kept with a
    source and trust tier, shown apart from claims the T3 crosswalk proves; (b) equal to the strong rules;
    (c) ignored until a human or CI confirms it.
    Open. No decision answers it; the brief's Claim layer records how far each source is trusted, which is (a).
23. Who watches the capture timer: (a, recommended) a scheduled GitHub Actions job that reads the newest manifest
    timestamp per machine and harness from R2 and fails on a gap; (b) the out-of-band agent checks heartbeats;
    (c) a local timer like `t3-fleet-lag-check`.
    **Answered:** [the ingest Worker watches for
    silence](../decisions/2026-12-03-the-ingest-worker-watches-for-silence.md): the ingest Worker's daily cron
    compares each enrolled machine and harness with its last receipt. Against the run's recommendation.
24. beep-effect's cursor and redaction code: (a, recommended) lift `transcript-page.ts` and the redaction schema
    into the new package, leaving beep-effect's ai-metrics untouched; (b) write new code here; (c) depend on
    `@beep/repo-ai-metrics` directly.
    Open. [Built here, liftable](../decisions/2026-12-03-built-here-liftable.md) leaves beep-effect's ai-metrics
    alone; whether its code is lifted or written fresh is not decided. The brief reads `transcript-page.ts` and
    `privacy.ts` first at `agent-record` steps 2 and 3.

Decisions 7, 14 and 23 are one question in three forms (an R2 secret in a public repository's Actions), and 15,
16 and 22 are another (what the footer is worth). The first is now answered: no secret in Actions, an ingest
Worker in front of the bucket and its cron as the watcher. The second is still open.

## Not done

- No idea was built.
- The judges saw lane names in the ids (`fable-3`, `kimi-2`), so a judge could tell which provider wrote an idea.
- The attacks were one model (Claude Opus 5.5), as were the clustering and the deepening.
- Nothing was re-run: every number above is an attack's own measurement, read from its output, not checked again.
