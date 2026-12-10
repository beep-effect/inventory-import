---
type: Research
title: "Trial 2: Bombadil on the import's screens"
description: "Property-based exploration of the import screens with Bombadil v0.8.1: catches a planted Ready-count break in 178 s and passes the real app in 6 minutes, but shrinking is unreadable and setup is heavy. Not worth a goal yet."
---

# Trial 2: Bombadil on the import's screens

Trial 2 of the [verification ladder](../README.md) tests whether Bombadil (Antithesis, open source, MIT) earns a place
beside the repository's unit tests and `bun run beep app journey` checks by exploring the import's screens on its own
and checking temporal properties over what a person sees.

## What was asked

From the [trial decision](../decisions/2026-12-08-one-packet-and-three-trials.md) and the ladder census
([report 01](01-the-ladder-rung-by-rung-and-checked.md)):

1. Install Bombadil from its official GitHub releases, pinned to the latest release, recording version, URL and sha256.
2. Run the app locally on a fresh database with the repository's local test sign-in and the sample file
   (`items_messy.csv`).
3. Write a Bombadil specification checking at every state that:
   - the five outcome counts shown (`Needs a decision`, `Cannot import`, `Ready`, `Left out`, `Already there`) add up
     to `All` and to the summary's `N rows read`;
   - the confirm button's number equals the `Ready` count;
   - no state shows an error boundary, Vite error overlay, or `/api/` 5xx response.
4. Prove the trial by breaking one count on screen in the worktree (uncommitted), seeing Bombadil fail with a trace,
   then restoring the code and seeing it pass.
5. Report shrinking quality, stability across runs, coverage compared with existing tests and journeys, real defects
   found, CI requirements, and a recommendation.

## Tool and app setup

- **Tool:** Bombadil `v0.8.1` (latest release at time of run, MIT license).
  - Binary URL: `https://github.com/antithesishq/bombadil/releases/download/v0.8.1/bombadil-x86_64-linux`
  - Checksum (sha256): `5a776ff47bf7408dda3878abd13b8e7757bdf05ec3a7249fcb95b9764181023f` (matches the release digest)
  - Stored locally in the git-ignored `.scratch/bombadil/v0.8.1/` folder.
  - Bombadil `v0.8.1` has no `--seed` flag; deterministic replay uses `--reproduce` on a recorded trace file instead.
- **App stack:** `bun run beep infra dev`, serving plain HTTP at `http://localhost:1337` on Alchemy's local providers
  with an empty database on every start. `bun run dev` stops on an untrusted local CA (trusting it requires `sudo`),
  and the lightweight Vite server cannot serve the review's edits.
- **Required flag:** `--instrument-javascript inline`. With Bombadil's default (`files,inline`), Bombadil rewrites
  every ES module the dev server serves for coverage instrumentation, and the app never left its loading skeleton
  across a 3-minute run (90 states).

## What was built

- **Specification:** `scratchpad/experiments/bombadil-import-screens/import-screens.bombadil.ts` (originally drafted
  as `import-screens.spec.ts`, renamed to `*.bombadil.ts` under the file-pattern exemption decision).
  - **Properties checked at every captured state:**
    - `outcomesAddUp`: the five outcome tabs in the `"Show"` toggle group sum to `All`, and `All` equals the summary's
      `"N rows read"`.
    - `importButtonSaysReady`: the number on `[data-import-button]` equals the `Ready` tab count.
    - `importAndSkipAddUp`: `"Import N, skip M"` sums to `All - Already there`.
    - `noErrorScreen`: no `"Something went wrong"` text and no `vite-error-overlay`.
    - `noApiServerErrors`: no same-origin `/api/` entry in `performance.getEntriesByType("resource")` with
      `responseStatus >= 500` (Bombadil's built-in `noHttpErrorCodes` checks only the navigation response; WebSocket
      handshakes are not resource timing entries and are not covered here).
    - Bombadil's four built-in defaults (`noConsoleErrors`, `noHttpErrorCodes`, `noUncaughtExceptions`,
      `noUnhandledPromiseRejections`).
  - **Actions:** weighted generator combining custom actions (`signIn` using the local test account, `useSample`
    pressing `"Use items_messy.csv"`, `continueDraft` pressing `"Continue"`) with Bombadil's built-in `clicks`,
    `inputs`, `scroll`, `back` and `reload`, filtering out the dev toolbar, theme switch, sample download links and
    sidebar links away from an open review.
- **Run command (no script file):**

```sh
bombadil browser test --headless --instrument-javascript inline --time-limit 6m \
  --output-path .scratch/bombadil/runs/run.bin http://localhost:1337/ \
  scratchpad/experiments/bombadil-import-screens/import-screens.bombadil.ts
```

- **File-pattern exemption (code change):** Because Bombadil serializes extractors into the browser page and runs them
  in its own runtime without Effect, Benjamin decided to exempt `*.bombadil.ts` by file pattern
  ([decision](../decisions/2026-12-09-bombadil-specs-are-exempt-by-file-pattern.md)). The narrow exemption was added
  to `packages/tooling/tool/cli/src/commands/Laws/internal/listed.ts`, `Sweep.check.ts`, `ScratchFiles.data.ts`,
  `scratchpad/tsconfig.json`, and `.fallowrc.jsonc`.

## What was seen

All runs used `bun run beep infra dev` at `http://localhost:1337` with headless Chrome on `dankserver`.

| Run | Setup | Duration | States (on review) | Result |
| --- | --- | --- | --- | --- |
| Default instrumentation | `--instrument-javascript` default | 3 min | 90 (0) | Never left loading skeleton |
| Early spec (wrong selector) | `--instrument-javascript inline` | 6 min | 1,698 (16) | Vacuous pass: looked for `[role="group"]` instead of `radiogroup` |
| Action-tuned (wrong selector) | `--instrument-javascript inline` | 6 min | 420 (37) | Vacuous pass (~110 non-Wait actions; selector still wrong) |
| **Planted break** | `Ready` tab printed `entry.n + 1`, `--exit-on-violation` | **178 s** | **418** | **FAIL (exit 2):** `outcomesAddUp` and `importButtonSaysReady` at 02:47 |
| Shrink of planted break | 20-minute shrink limit | 20 min | 23 shrink runs | Cut 417 actions to 317 (almost all `Wait`s); reproduced 3/3 in calibration |
| Restored code (run 1) | Break reverted, before sign-in wait fix | 6 min | 0 on review | Exit 0, but stuck re-submitting sign-in 178 times at ~30 ms intervals |
| **Restored code (run 2)** | Break reverted, spec waits while submit disabled | **6 min** | **948 (52)** | **PASS (exit 0):** 13 sample uploads, 1 sign-in, 0 violations |

### The planted break

In `packages/review/src/Region/ReviewFilters.component.tsx` (uncommitted, reverted afterward), the wide tab's count was
changed to `entry.id === "Ready" ? entry.n + 1 : entry.n`.

- **Seen in browser before running Bombadil:** tabs showed `Needs a decision 24`, `Cannot import 21`, `Ready 156`,
  `All 200`, while the button still read `"Import 155, skip 45"`.
- **Seen from Bombadil (`--exit-on-violation`):** exited with code 2 after 178 s and 418 states. At `02:47` it
  reported both:
  - `outcomesAddUp` violated (`shownCounts`: `All 200`, `Cannot import 21`, `Needs a decision 24`, `Ready 156`;
    `rowsRead: 200`)
  - `importButtonSaysReady` violated (`importButton: "Import 155, skip 45"`).

### The vacuous-pass trap

Two full 6-minute runs reported zero violations before the planted break exposed a bug in the spec itself: the review's
outcome tabs use a `radiogroup`, while the first extractor queried for a `group`, returning `null` so `outcomesAddUp`
and `importButtonSaysReady` passed vacuously. The rule that a trial is only done after failing on a planted break caught
this directly.

### Shrinking and stability

- **Shrinking:** Not usable as a human-readable minimal trace. In 20 minutes and 23 runs, Bombadil reduced 417 actions
  to 317, almost all of them `Wait` actions. Calibration reproduced the violation 3 of 3 times, so replay works, but
  reading a 317-step trace to diagnose a bug is worse than reading the violation snapshot directly.
- **Stability across runs:** Bombadil `v0.8.1` has no `--seed` flag (only `--reproduce` for an existing trace). A
  second passing 6-minute run with the final spec to measure state-count variance was **not verified**.

## Real defects found

None confirmed.

- **Unclear (not reproduced):** In the first restored run, Bombadil switched to Tom Becker, signed out of all accounts,
  and then sat on a spinning `"Sign in"` button. Repeating the same steps by hand signed in within seconds. The spec's
  custom `signIn` action was firing every ~30 ms (178 submissions) while the button was already disabled, which is the
  likeliest cause. Waiting while `submit.disabled` is true resolved it.

## Coverage vs existing tests and journeys

- **What Bombadil covers that unit tests and `bun run beep app journey` do not:** arbitrary interleavings of real
  clicks, typing, scrolling, browser back and page reloads on the live app, checking invariants at every intermediate
  DOM state rather than only at scripted checkpoints.
- **What existing tests and journeys cover that Bombadil cannot:** deterministic assertions on specific multi-step
  workflows (such as confirming an import and checking the Result step's final counts against the database), fast
  feedback (seconds instead of 6+ minutes), and clean failure traces pointing at a single step.

## What CI would need

- **Action pinning:** `bombadil-action@v3` defaults to Bombadil `0.7.3`, so CI would need to pin `v0.8.1` explicitly
  (or download the verified release binary directly).
- **Runtime environment:** a full local dev stack (`bun run beep infra dev`), headless Chrome, and
  `--instrument-javascript inline`.
- **Time per run (guess):** ~8–12 minutes per job (2 minutes for stack startup and warm-up, 6 minutes for exploration,
  plus binary/browser setup), without shrinking. Shrinking would add another 10–20 minutes on failure.

## Cost and limits

- **Effort:** ~3–4 hours across spec authoring, selector/instrumentation debugging, planted-break verification, and
  adding the `*.bombadil.ts` law exemption.
- **Limits observed:**
  - Needs `--instrument-javascript inline` on Vite dev servers, disabling file-level coverage guidance.
  - Shrinking is slow and leaves hundreds of `Wait` steps.
  - Extractors cannot import Effect or repository code and must be exempted from Effect source laws.
  - Non-deterministic exploration without a seed flag makes CI flakiness harder to bound.

## Recommendation

**Not worth a goal right now.** Keep `scratchpad/experiments/bombadil-import-screens/` as an on-demand scratch
experiment rather than a required CI gate.

What would have to be true before seeding a goal:

1. A target screen with high UI-state complexity (for example, once `goals/workflow-table` adds richer inline editing
   and filter combinations) where scripted journeys miss real state-transition bugs.
2. Faster, readable shrinking (or a decision to run Bombadil nightly as a fuzz job that reports violation snapshots
   without shrinking).
3. A documented baseline of stability across repeated runs on the target screens.
