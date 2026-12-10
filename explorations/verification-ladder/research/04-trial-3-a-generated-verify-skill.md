---
type: Research
title: "Trial 3: a generated verify skill"
description: "A generated verify-import skill following pstack's contract plus a new import-sample journey command: catches a planted Result-count break in 48 s, passes the restored app in 34–38 s, and is faster and more reliable than ad-hoc browser checks. Worth keeping as-is; no separate goal needed."
---

# Trial 3: a generated verify skill

Trial 3 of the [verification ladder](../README.md) tests whether a generated verify skill following pstack's
`create-verification-skill` contract earns a place in `.agents/skills` beside `CLAUDE.md`'s instruction to look at
changes in the headless browser.

## What was asked

From the [trial decision](../decisions/2026-12-08-one-packet-and-three-trials.md) and the
[verify-skill decision](../decisions/2026-12-09-the-verify-skill-follows-pstacks-contract-in-the-agent-kit.md):

1. Read pstack's `create-verification-skill` contract (Lauren Tan, MIT, read from `cursor/plugins` at `1d1b72a`; no
   file copied, plugin not installed): sections Launch, Doctor, Drive, Evidence, Cleanup, Helpers, a map of the top
   three to five features, and one end-to-end run before hand-over.
2. Write the skill at `.agents/skills/verify-import/SKILL.md`, with every step using commands of the repository's CLI
   (`docs/standards/commands-only.md`), keeping evidence in `.scratch/shots/`.
3. Drive the import of `items_messy.csv` from the first screen through Review and Confirm to the Result step, checking
   that the Result step's counts agree with what was confirmed and add up to the rows read.
4. Execute one end-to-end run following the skill verbatim, inspect the screenshots, clean up, and confirm the
   evidence survives cleanup.
5. Prove the trial by breaking a count shown on the Result step in the worktree (uncommitted), seeing the skill fail
   with the mismatch, then putting the code back and seeing it pass.

## What was built

### Code (new CLI journey command and tests)

No existing journey read the Result step's counts after confirming an import, so a new journey was added following the
existing journeys:

- `apps/inventory/cli/src/commands/Journey/ImportSample.command.ts` — launches headless Chromium, clicks
  **Use items_messy.csv**, reads Review counts and the confirm button (**Import 155 items**), confirms, reads the
  Result step's **Rows to show** counts, writes four screenshots plus `record.txt` and `record.json` to
  `.scratch/shots/verify-import/` (or `--evidence <dir>`), and exits 0 (`PASS`) or 1 (`FAIL`).
- `apps/inventory/cli/src/commands/Journey/ImportSample.rules.ts` — count parsing and invariant checks.
- `apps/inventory/cli/test/ImportSample.test.ts` — unit tests for the count rules (10 tests passing alongside
  `Journey.test.ts`).
- Registered in `apps/inventory/cli/src/commands/Journey/Journey.command.ts`; `docs/commands.md` regenerated.

### Skill and feature map

- `.agents/skills/verify-import/SKILL.md` (linked into `.claude/skills` and `.codex/skills`, listed in
  `.agents/skills/README.md` and `docs/agents.md`).
- Feature map in `.agents/skills/verify-import/features/` covering five user-facing features:

| Feature | Journey |
| --- | --- |
| Import the sample file | `import-sample`, on the skill's stack |
| Settle a row in the Review | `two-reviewers`, which starts its own stack |
| Take back an import | None (driven by hand until a journey exists) |
| Edit an item | `item-editor`, on a stack with `items_clean.csv` imported |
| Sign in and switch accounts | `browser-accounts`, `username`, `browser-handoff`, each starting its own stack |

## What was seen

### Run 1 (clean rerun, testing the fixed wait-for-ready loop)

The first run on `beep-worker` (2026-12-09 20:22–20:26Z) passed in 29 s after a 1m55s launch, and exposed one defect
in the skill: `tail -f | grep -m1` kept the pipe open until its 3-minute timeout. That was replaced with a 2-second
polling loop (`for i in $(seq 90); do grep -m1 "Website\] ready at" ... && break; sleep 2; done`).

Re-running the skill verbatim on a fresh checkout:

- **Launch:** `[Website] ready at http://localhost:1337` returned in **4 seconds** (03:59:55Z–03:59:59Z).
- **Doctor:** `/api/v1/system/status` answered `401`; `bun run beep leftovers stacks` listed 1 running `dev stack`
  for the worktree.
- **Drive:** completed in **34 seconds** (04:00:28Z–04:01:02Z):
  - `Review: 200 rows read · 20 values fixed automatically · “Internal Notes” is not imported (20 rows have a value)`
  - `Review, Show: Needs a decision 24 · Cannot import 21 · Ready 155 · All 200`
  - `Confirm: Import 155 items`
  - `Result, Rows to show: Not imported 45 · Imported 155 · Already there 0 · All 200`
  - Verdict: `import-sample PASS  confirmed 155, the Result step agrees, and its counts add up to the 200 rows read`
- **Evidence:** opened `02-review.png` and `04-result.png`; both matched `record.txt`. All 6 evidence files remained
  in `.scratch/shots/verify-import/` after cleanup.

### Planted break (seen failing)

In `packages/catalog/web/src/Result/ResultStep.rules.ts` (line 153, uncommitted), `["Created", importWords.Created,
result.created]` was changed to `result.created - 1`.

- **Worktree gotcha caught live:** on the first attempt without `node_modules` installed in the worktree, Vite
  resolved `@inventory/catalog-web` up to the primary clone and silently passed (`Imported 155`). Running
  `bun install --frozen-lockfile` (1.8 s) linked `node_modules/@inventory/catalog-web` to the worktree. This gotcha
  was added to `SKILL.md`.
- **On the worktree's own code:** `import-sample` ran in **48 seconds** (04:03:36Z–04:04:24Z) and exited **1**:
  - `Result, Rows to show: Not imported 45 · Imported 154 · Already there 0 · All 200`
  - `Result: it says Imported 154, but the confirm said "Import 155 items"`
  - `Result: its counts add up to 199, but All says 200`
  - `import-sample FAIL  2 counts disagree between the Review, the confirm and the Result step`

### Restored code (seen passing)

`ResultStep.rules.ts` was reverted (`git checkout --`), a fresh Dev stack launched, and `import-sample` ran in **38
seconds** (04:05:20Z–04:05:58Z), exiting **0**:

- `Result, Rows to show: Not imported 45 · Imported 155 · Already there 0 · All 200`
- `import-sample PASS  confirmed 155, the Result step agrees, and its counts add up to the 200 rows read`

Cleanup left `bun run beep leftovers stacks` reporting `Nothing is left over.`, with all 6 evidence files intact in
`.scratch/shots/verify-import/restored/`.

## Contract vs repository-specific work

- **From pstack's contract (~35%):** the six-section layout (Launch, Doctor, Drive, Evidence, Cleanup, Helpers), the
  five-feature map in `features/`, the rule that Cleanup runs on failure too, and requiring one end-to-end run before
  hand-over.
- **Invented for this repository (~65%):** the typed Effect CLI journey (`ImportSample.command.ts` + rules + tests)
  to obey `docs/standards/commands-only.md`, Alchemy Dev stack launch/ready/leftovers handling (`bun run beep infra
  dev`, `bun run beep leftovers stacks`), the exact Review/Confirm/Result count invariants, and the worktree
  `node_modules` gotcha.

## Comparison with ad-hoc "look at it in the headless browser"

Following `verify-import` is noticeably faster and more reliable than driving Playwright MCP tools by hand:

- **Time:** ~45 seconds total end-to-end on a warm machine (4 s launch + 34–38 s drive) vs 3–8 minutes of interactive
  Playwright tool turns.
- **Steps:** 5 fixed commands vs 15–25 ad-hoc snapshot/click/wait turns.
- **Where an agent can still go wrong:** forgetting `bun install --frozen-lockfile` in a fresh worktree (now in
  Gotchas), forgetting to send `SIGTERM`/`SIGINT` to the `alchemy dev` child PID if a harness kills only the shell
  wrapper, or running a second import on the same stack without restarting (caught explicitly by the journey).

## Auto-load vs manual invocation

**Load automatically when its description matches** (standard `.agents/skills` discovery, not manual-only). Its
description triggers specifically on changes to the import's screens, counts, or confirm flow, and when `CLAUDE.md`'s
"Look at it" applies — exactly when an agent would otherwise improvise a slower, less consistent Playwright session.

## Keeping it true

When any screen copy that `ImportSample.command.ts` waits for changes (sample button, `"rows read"`, **Show** group,
confirm button, Result heading, or **Rows to show**), the journey fails immediately at that step naming what it waited
for. Updating `ImportSample.command.ts` and `ImportSample.test.ts` in the same PR keeps the skill true; the four
other features in `features/` already map to existing journeys except Take back.

## Cost and limits

- **Effort:** ~2 hours total (reading pstack's contract, writing `ImportSample` + tests + skill + feature map, and
  running the clean, planted-break, and restored passes).
- **Limits:** `bun run beep infra dev` uses ~3.6–5.1 GiB RAM while running, so only one stack should run at a time on
  memory-constrained machines.

## Recommendation

**Worth keeping now — no separate goal needed.** The skill and `import-sample` journey already land in this PR and
immediately make `CLAUDE.md`'s "Look at it" deterministic, fast (~45 s), and self-checking. The only natural follow-up
is adding a `take-back` journey when take-back screens next change, which needs no dedicated goal.
