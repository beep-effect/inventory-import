---
type: Goal
title: "Package quality loop"
description: Every package, app, repo script and config, and the tests of each, reviewed and fixed under the effect-first, schema-first and crispen lenses in up to four review-and-fix rounds a package, bottom-up by dependency, one pull request a package, with nothing a person sees changed.
status: done
from: explorations/ideal-architecture
carriedFrom: goals/quality
---

# Package quality loop

Benjamin asked on 2026-11-29 for a `/quality-review-fix-loop` over "every module & package throughout the
repository", using the principles of `/effect-first-development`, `/schema-first-development` and `/crispen`, "for a
maximum of 4 iterations on each module", and "the same for tests". [PLAN.md](PLAN.md) has the order, the iteration and
what is his.

**Where it comes from.** A goal is made when an exploration graduates. Like [quality](../quality/SPEC.md), this one is
an exception he asked for by name: it comes from a request in a working session, and its decisions were settled in a
grilling round the same day (below). `from` names the quality goal because this is the same kind of work carried to
every package.

## Objective

1. Every package under `packages/` and `apps/`, its `src/` and its `test/`, has been through the loop: a review by
   four lenses (effect-first, schema-first, crispen, tests), the findings fixed, and the review run again, until a
   fresh review finds nothing to fix or four rounds have run.
2. The same for the repository's own scripts and configs (the root `alchemy.run.ts`, `vitest.shared.ts`, each
   package's `scripts/`, the `turbo.json` and `tsconfig` files), for `packages/ontology` and for `packages/patches`.
3. What the loop found and could not fix is written down where it belongs: a question for Benjamin, a change to
   beep-effect's kit, a rule body the lock holds, or a candidate for a new law.

## Non-goals

- No change to what a person sees: no count, sentence, screen or outcome of a row. A finding that would change one is
  a question for Benjamin, not a fix.
- No rule body that a model's lock holds (`packages/catalog/domain/test/Catalog.lock.json`,
  `packages/usage/domain/test/Usage.lock.json`) is edited, and no lock is written again. Such a finding is listed for him with its file, line and the change proposed.
- The four packages copied from beep-effect (`@beep/types`, `@beep/identity`, `@beep/schema`, `@beep/utils`, each with
  a `vendor.json`) are reviewed but not edited here. Their findings are a list for beep-effect.
- The shadcn components in `packages/foundation/ui-system/ui/src/components/` are not reviewed, except a component changed by hand here.
  `vendor/`, `scratchpad/` and generated files (the ontology's Turtle, `routeTree.gen.ts` and the like) are not in
  the loop, and generated files are never edited by hand.
- No new law in `bun run check`. A finding seen in three packages or more is a candidate, for him.
- No new rule of the import.

## Constraints

- The loop starts after pull requests 139 (the idiom sweep) and 133 (atoms batch 4) are merged, from `main`.
- One branch and one pull request a package, each round its own commit. The smallest packages share one.
- The app works after every commit; `bun run check:changed` passes before each commit and `bun run check` before
  each push.
- The ledgers, the baselines and the strict ceilings only fall.
- A pull request that touches a screen is walked in the browser before it is opened, as `CLAUDE.md`, "Look at it", says.
- A package's pull request is set to merge itself once its own review finds nothing to fix and `bun run check`
  passes: `gh pr merge <n> --merge --auto --match-head-commit <sha>`. Benjamin authorized this on 2026-11-29 for this
  goal's package pull requests only. It never merges over a conflict and never pushes to `main`.
- Reviewers and fixers run on Codex `gpt-6.2-sol` medium. A reviewer never edits; a fixer edits only its package and
  the docs that name what it changed.

## Acceptance

- [x] Every row of [PLAN.md](PLAN.md), "The packages", reads `done`, with its pull request merged and the round it
      stopped at. A row stopped at round 4 with findings left lists them.
- [x] `bun run check:full` passes on `main` after the last pull request.
- [x] On a fresh database, `items_messy.csv` through Confirm in the browser, with the three numbers read (200 rows, 155
      imported, 155 stored), on `main` after the last pull request that touches a screen.
- [x] Every ledger under `packages/tooling/tool/cli/ledgers/` on `main` at the end reads no more than at step 0.
- [x] `git log --oneline <step-0 sha>..main -- packages/catalog/domain/test/Catalog.lock.json
      packages/usage/domain/test/Usage.lock.json` lists no commit of this goal's.
- [x] The beep-effect list, the questions, the lock-held findings and the law candidates are each in the plan, and
      each question has his answer or is marked his.

## Decisions

Settled in the grilling round of 2026-11-29. In each, Benjamin chose and the agent recommended the same.

| # | Question | His answer |
| --- | --- | --- |
| 1 | When the loop starts | After pull requests 139 and 133 merge, from `main`. Until then the packet and the briefs are prepared, and no code changes |
| 2 | What a fixer may apply without asking | Every finding under the three lenses, blockers and enhancements alike, that changes nothing a person sees and no rule body the lock holds. The rest is a question for him |
| 3 | Tests | In the same loop, through a fourth lens: tests reviewed with their package, in the package's pull request |
| 4 | Who reviews and fixes | Codex `gpt-6.2-sol` medium, four lenses a package (not the skill's ten), findings written to files and read distilled |
| 5 | Where the plan lives | This goal, an exception like quality |
| 6 | What a pull request holds | One package with all its rounds; the smallest packages share one |
| 7 | Order | Bottom-up by dependency, at most four packages at once |
| 8 | Rule bodies the lock holds | Reviewed, not edited; listed for him |
| 9 | How the layers move on | Each package's pull request merges itself when its gate holds and its checks pass (authorized for this goal only) |
| 10 | What proves a screen package | `bun run check`, then the sample import walked in the browser on a fresh database, written in the pull request |
| 11 | A finding that recurs | A law candidate in the plan for him; no law built |
| 12 | What is a module | Package and app source and tests; repo scripts and configs; the ontology and the patches; docs only where a fix makes them wrong |
| 13 | The vendored kit | Reviewed here, fixed in beep-effect on his say-so; no local edit |
| 14 | shadcn components | Out, except a component changed by hand here |
