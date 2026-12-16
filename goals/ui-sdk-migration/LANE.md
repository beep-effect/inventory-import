---
type: Plan
title: "ui-sdk migration, a lane"
description: "What one lane of the ui-sdk migration reads, owns, writes and checks, and what it hands back to the orchestrator, with the orchestrator's own loop for launching lanes and merging them into one pull request."
---

# A lane

You are given one row of the Lanes table in [PLAN.md](PLAN.md): the files you own. You work in
`.claude/worktrees/ui-sdk-<lane>` on `ui-sdk-migration/<lane>`, cut from `ui-sdk-migration/integration` after step 2.

## Read, in this order

1. `CONTRACT.md` (written by step 1 of the plan): the rows of your files, and the consumer rewrite table. It is the only API you code
   against; a sibling lane's half-done file is not.
2. [Report 02](../../explorations/ui-sdk-migration/research/02-ui-sdk-api-and-component-map.md): section 1.3 (find X,
   write Y), your rows of section 2, and section 5's gotchas.
3. `node_modules/@ui-sdk/react/docs/llms.txt`, then only the component pages your files need
   (`docs/components/<name>.md`). For a primitive built from behaviours, `node_modules/@ui-sdk/core/skills/ui-sdk/`
   `references/create-component.md`, and `docs/core.md` searched by heading, never read whole. Never read `dist/*.js`.
4. `docs/ui.md` and `docs/kit.md` for the house rules a kit file keeps; report 03, section 6 lists them.

## Do, for each file you own

1. Rewrite it on the ui-sdk part the contract names, keeping our Tailwind classes, tokens and variants, with the
   selectors rewritten by hand from report 02, 1.3 (`data-[state=open]` to `data-open`, `--radix-*` to
   `--anchor-width` and the rest, `animate-out` to `data-ending-style`). No adapter for Radix props.
2. Keep the file to every law: readonly props, no type assertion, atoms rather than state or effect hooks, effect
   imports, `import * as React`, class order (`bun run format -- <files>`), no new ledger line.
3. A consumer lane rewrites each call site in its package to the contract, and that package's tests with it.
4. Commit each working file or cluster with a conventional message naming `goals/ui-sdk-migration`; run
   `bun run check:changed` where checks may run (a linked worker or CI); if you commit red because a sibling's
   contract part is not yet in your branch, say so in the message.

## You may not

- Touch a file another lane owns, the catalog, a `package.json`'s dependencies, `bun.lock`, the exports map,
  `theme.css`, a ledger or `docs/commands.md`. Need one changed: write it in your hand-back for L0 or LZ.
- Change `CONTRACT.md`. A part the contract got wrong is a question to the orchestrator.
- Push, open a pull request or merge.
- File or comment on a ui-sdk issue. A bug in ui-sdk is worked around, and named in the hand-back.

## Done

- Every file you own matches its contract row; `rg 'radix-ui|@base-ui|cmdk|vaul|sonner|react-day-picker|asChild|data-\[state='`
  over your files prints nothing.
- Your package's type-check, lint and tests pass where checks may run, or each failure is named with the sibling
  part it waits on.
- For a change a person sees: the screens you looked at in the headless browser, what you typed and pressed, and
  what you read, or "not seen on screen".

## Hand back

One message: the branch and its head, the files changed, the checks run with their exit codes, what you looked at,
the ui-sdk bugs met and their workarounds, what you need from L0 or LZ, and under **Needs Benjamin** any product
question you met (or "Nothing needs Benjamin").

## Machines and worktrees

These limits are the orchestrator's, set 2026-12-09.

- **Where lanes edit.** On DankStation, in `.claude/worktrees/ui-sdk-<lane>` (made with `git worktree add` only).
  - No `bun install` runs there, and no language server, test, type-check, law, browser or format.
  - A lane reads ui-sdk's docs and types from the integration worktree's `node_modules`
    (`.claude/worktrees/ui-sdk-integration/node_modules/@ui-sdk/`).
  - At most five lanes edit at once. The rest wait.
- **Where checks run.** On beep-worker, one heavy command at a time, queued by the orchestrator. dankserver is the
  second machine, used only after asking the portfolio orchestrator. The integration worktree formats.
- **The worktrees, for exact cleanup.** The integration worktree is `ui-sdk-integration`. The lane worktrees are
  `ui-sdk-l1`, `ui-sdk-l2`, `ui-sdk-l3`, `ui-sdk-l4`, `ui-sdk-l5a`, `ui-sdk-l5b`, `ui-sdk-l6`, `ui-sdk-c1`,
  `ui-sdk-c2`, `ui-sdk-c3`, `ui-sdk-c4`, `ui-sdk-c5`, `ui-sdk-l8` and `ui-sdk-l9`, all under `.claude/worktrees/`.
  Each lane's branch is `ui-sdk-migration/<lane>`.
- **The waves.** First the kit's core: L1, L2, L3, L4 and L6. Second: L5a, L5b, C5, L8 and L9. Third, the consumers,
  who then read finished kit files: C1, C2, C3 and C4. C4 also owns the 22 files of
  `scratchpad/experiments/data-table/` that import the kit (step 0's history), unchecked.

## The orchestrator's loop

1. Read `~/.local/state/beep/palantiri/account-headroom.json` and route each lane to an approved, ready route (an
   Opus 5.5 child or Codex `gpt-6.2-sol` medium); lane checks and browsers run on a linked worker or CI.
2. Do steps 0 to 2 yourself on the integration branch; they set the contract every lane reads.
3. Launch steps 3 to 16 at once, each with its row of the Lanes table, this file and the contract, and nothing
   else.
4. As each hands back, read its hand-back, not its diff; answer contract questions by changing `CONTRACT.md` on the
   integration branch and telling every lane affected.
5. Once all have handed back, run step 17 (merge in table order, fix to green), then LZ, then step 19's proof with
   the `qa` agent, then the gate. Wait inside the turn; a step that is Benjamin's is asked with the ask tool.
