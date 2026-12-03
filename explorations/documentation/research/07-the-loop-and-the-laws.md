---
type: Research
title: "The loop and the laws: how a documentation standard is held and kept up"
description: "What already holds and reviews code here (the law machinery, the package quality loop, traits, the review skills, CI's scheduled jobs, the merge gate), Benjamin's documentation wishes split into what a syntax-tree law can decide, what needs a model and what generation removes, and four shapes for an out-of-band documentation loop, with a staleness score tried on 423 exports."
from: explorations/documentation
---

# The loop and the laws

Read in the worktree `.claude/worktrees/documentation` at `79d29c24` (branch `documentation/exploration`, cut from
`origin/main`). Every count below names the command that made it; "src" means
`git ls-files 'packages/**/src/**/*.ts(x)' 'apps/**/src/**/*.ts(x)'` without the copied shadcn components
(`packages/foundation/ui-system/ui/src/components/**`) and `*.gen.ts`.

## Part A: what exists

### The law machinery

- **Where a law lives.** Each law is a `*.check.ts` under `packages/tooling/tool/cli/src/commands/Laws/`, with its
  syntax-tree code in `Laws/internal/*Code.ts` and a test in `packages/tooling/tool/cli/test/`. `ls Laws/*.check.ts`
  counts 46; `ls packages/tooling/tool/cli/test/*.test.ts` counts 145. Every root law runs in every tier of
  `bun run check` from one list (`Check/CheckLaws.command.ts:30`).
- **What a law reads with.** Laws parse with `oxc-parser` (`Laws/internal/tagsCode.ts:29`; `oxc-parser` 0.161.0 at
  `packages/tooling/tool/cli/package.json:102`). The parse exposes comments: the module-header law already tells a
  JSDoc block from a `//` comment and looks for `@packageDocumentation` (`Laws/internal/idiomsCode.ts:262-265`). The
  promises law also uses TypeScript's checker (`docs/laws.md:140-142`). So a JSDoc law needs no new parser, and a law
  that must resolve a symbol has a typed precedent.
- **Ledgers.** A law that starts with places on `main` gets a `ledgers/<law>.json` per package, a count per file,
  which only falls; it is compared with the ledger where the branch left `main` (`docs/laws.md:261-264`). A ledger may
  rise once, by the new rule's places alone, when a rule joins a law (`docs/laws.md:284-293`).
- **No check is turned off.** No `oxlint-disable`, `eslint-disable`, `@ts-ignore` or `@ts-nocheck` in our code;
  a rule's exception is written where the rule is set (`docs/laws.md:163-169`, `silenced:check`). A documentation
  law's exceptions would therefore live in the law's source or a ledger, never in a comment.
- **At edit time.** In Claude Code three idiom laws read each file as it is edited and name the new line
  (`bun run beep hook idioms`, `docs/laws.md:156-158`). A documentation law can hook the same way.
- **Linters present.** oxlint 1.95.0, no eslint and no Biome in the root `package.json` (`grep -n
  "eslint\|biome\|docgen\|tsdoc\|typedoc\|jsdoc" package.json`: 0 hits; `oxlint` at lines 139, 208). The installed
  oxlint ships 23 `jsdoc` rules (`node_modules/.bin/oxlint --rules | grep -ci jsdoc` in the primary clone: 23; the
  worktree has no `node_modules`), among them `check-tag-names`, `require-param`, `require-param-name`,
  `require-returns`, `empty-tags`, `no-blank-blocks`. None is turned on: `git grep "jsdoc" -- '.oxlintrc*'` finds
  nothing.
- **The current standard.** `docs/building.md:226-245`: every export of a contract, domain or host package, `src/api`
  and `src/server` has a block; its first sentence says what it is for, "Then the rule it protects or the decision it
  records, and why" (line 231); every exported schema has `.annotate({ description })` (line 232); `@category` and
  `@since` on a model's block files "and nowhere else" (lines 243-245); no commented-out code (line 242). Only the
  module header is a law (`module-headers:check`, `docs/laws.md:149-150`).

### The package quality loop

- **What it was.** `goals/package-quality-loop/SPEC.md:23-27`: every package reviewed by four lenses
  (effect-first, schema-first, crispen, tests), fixed, reviewed again, until a fresh review finds nothing to fix or
  four rounds have run. One branch and one pull request a package (`SPEC.md:48`), bottom-up by dependency, four at
  once (`SPEC.md:84`). It is finished: 28 rows `done` (`PLAN.md:32-59`; `grep -c "| done" PLAN.md`: 28), 27 of them
  packages with a pull request (infra's has two, #410 and #434) and one the kit's review-only row, acceptance checked
  on `main` at `16b14fe6` (`PLAN.md:100-107`).
- **One round** (`PLAN.md:66-92`): four read-only reviewer sessions, one a lens, each writing
  `.scratch/ql/<package>/round-<n>/<lens>.md`; a sort into six kinds (fix, a question for Benjamin, lock-held,
  beep-effect, law candidate, rejected); one fixer session; the next round on the new commit. It stops at the first
  round with no "fix" finding or after round 4. A round in which every lens fails is `blocked` and does not count
  (`PLAN.md:173-174`).
- **The artifacts.** In `.claude/worktrees/ql-small-a/.scratch/ql/patches/` each round holds `<lens>.json`,
  `verdicts.json` (each finding `confirmed` or `refuted`, with a reason), `sorted.json`, `fixed.json` and logs, and
  `summary.json` counts per round: round 1 of `@inventory/patches` found 22, confirmed 17, fixed 17, held 0. So a
  verifier stage sits between review and fix, which `PLAN.md`'s "One round" does not list as a step; the plan names
  "the verifier" only in passing (`PLAN.md:117`, `:177`).
- **The driver is not in the repository.** `git grep -n QL_BACKEND` finds one line, `PLAN.md:176`. No
  `*.command.ts` runs the loop. It ran from session scratchpads; I did not find its source.
- **QL_BACKEND.** Reviewers and fixers ran on Codex `gpt-6.2-sol` medium (`SPEC.md:56-57`). When Codex answered 429
  until 2026-12-02, `QL_BACKEND=claude` ran every lane as headless Claude `claude-opus-5-5` medium with the same
  prompts and gates (`PLAN.md:173-179`).
- **Its law candidates became laws.** The loop's eight candidates (`PLAN.md:136-151`) were sent to Benjamin, and four
  are now `LoopLaws.check.ts` with ledgers (`Laws/LoopLaws.check.ts:1-21`). That is the path a judgement finding seen
  in three packages takes to a law here.

### Traits

- **What it is.** An advisory judge of rules no law can decide: five trait files, the decision model
  `perplexity/pplx-decider-v1.2`, called through an MCP server before a commit (`goals/traits/SPEC.md:15-20`; the
  server is plan step 5, `goals/traits/PLAN.md:20`). Its five traits are five of crispen's ladder rules (`SPEC.md:17-18`),
  so a documentation trait would be a sixth, outside the goal's scope. On 24
  trial files: 32 findings, 30 true, the same on a second run, under two seconds, about a cent
  (`explorations/traits/BRIEF.md:17-21`; `research/04-the-five-traits.md:19-33`).
- **Its limits by decision.** No check in `bun run check` or CI, no command of ours around it, a finding fails nothing
  (`goals/traits/SPEC.md:24-27`, `:37`); a trait holds only a rule no law can decide (`BRIEF.md:80`); a trait is added
  only on Benjamin's approval by dialog (`SPEC.md:34-35`). Nothing is built: all seven steps `todo`
  (`goals/traits/PLAN.md:14-22`).

### Skills, reviewers, sweeps, the merge gate

- `quality-review-fix-loop` is the closing loop: green baseline, ten read-only reviewer roles, triage, fixers by write
  surface, three rounds (`.claude/skills/quality-review-fix-loop/SKILL.md:28-29`, `:113-133`). Its defaults still
  name beep-effect's `.patterns/jsdoc-documentation.md` and `bun run beep quality jsdoc-inventory`
  (`SKILL.md:53-56`), neither of which exists here.
- `docs/agents.md:66-68`: a `reviewer` sub-agent reads what changed since a commit and reports at most ten defects.
- **Sweeps** (`docs/standards/sweeps.md:16-29`): a change across many files because a rule changed is a command's
  output on fresh `main`, opened with `--sweep`, one at a time, merged the same hour; a branch that meets it reruns the
  command. A change a person (or an agent) wrote across many files is not a sweep (`sweeps.md:38-41`).
- **Commands only** (`docs/standards/commands-only.md:9-11`, `:19-21`): anything run is an `effect/cli` command on
  the CLI that owns it. A documentation loop's driver, unlike the quality loop's, must be a `bun run beep` command.
  A `docs` group already exists on the repository's CLI (`bun run beep docs commands --write`, which writes
  `docs/commands.md` from each command's annotation, `Docs/Docs.command.ts:80-86`), so `docs stale` and `docs loop`
  would be subcommands of it.
- **Working method** (`docs/standards/working-method.md:18`, `:21-22`): every number in a report names its command, and
  "a correction I make twice becomes a rule". The loop's law-candidate path (a pattern seen in three packages becomes a
  law) is the same rule applied to reviews; a documentation loop should write its repeated findings the same way.
- **The merge gate.** `bun run beep pr merge <n> --wait --head <sha>` refuses while `main`'s last run or the pull
  request's own run has a red job, re-checks against a moved `main`, and merges with `--match-head-commit`, never
  `--auto` (`packages/tooling/tool/cli/src/commands/Pr/Pr.command.ts:154-160`). Merging needs Benjamin's say-so
  (`CLAUDE.md`, "Never ... merge a pull request ... unless Benjamin asks").

### CI and scheduled work

- Five workflows. Two are scheduled: `fallow.yml` (`cron "47 9 * * *"`, line 19) runs mutation and similar-code
  jobs that keep JSON as an artifact and never fail (`fallow.yml:119-204`); `proofs-nightly.yml` (`cron "23 8 * * *"`,
  line 14) opens or comments on one issue when a job fails, through `bun run beep ci nightly-failed`
  (`proofs-nightly.yml:7-9`). Neither opens a pull request.
- No workflow calls a model for review: `grep -n -i "claude\|codex\|anthropic\|openrouter" .github/workflows/*.yml`
  finds one line, `deploy.yml:271`, which hands `secrets.OPENROUTER_API_KEY` to the production deploy for the app's own
  AI features, in a job behind `environment: production` (`deploy.yml:260`). `ci.yml` reads only the turbo cache
  tokens (`ci.yml:86`); `deploy.yml` also reads Cloudflare, sign-up and telemetry secrets
  (`grep -n "secrets\." .github/workflows/*.yml`). So an OpenRouter key (the route Traits uses) exists as a repository
  secret, scoped to production, not to a scheduled job.
- The fallow goal (`goals/fallow/SPEC.md:4-5`, `status: done`) is the template for adopting an advisory tool: reports
  first, nightly jobs, then a gate on new findings only (`goals/fallow/PLAN.md:17-26`).

### Where the code stands today

| Measure | Command | Count |
| --- | --- | --- |
| Exported declarations in src | awk over src, `^export (const\|function\|class\|interface\|type\|declare\|abstract class\|enum) ` | 6,114 |
| ... with a block ending on the line above | same awk, previous line ends `*/` | 5,858 (256 without) |
| Comment lines with a date `20YY-MM-DD` | `git grep -E '^\s*(\*\|//).*20[0-9]{2}-[0-9]{2}-[0-9]{2}' -- packages apps \| wc -l` (files: `-l`) | 652 lines in 394 files (266 in `packages/tooling/tool`; 5 lines are in `.json`) |
| ... naming "Benjamin" | same, `.*(Benjamin)` | 394 lines, 258 files |
| ... naming `goals/` | same, `.*(\bgoals/)` | 300 lines, 210 files |
| ... naming `step N` | same, `.*(\bstep [0-9]+)` | 236 lines, 159 files |
| ... naming `explorations/` | same | 108 lines, 77 files |
| ... naming a pull request number | same, `#[0-9]{2,4}\b\|pull request [0-9]+` | 15 lines, 14 files |
| `@category` lines | `git grep -E '@category' -- packages apps` | 3,626 in 600 files, 74 distinct values |
| `@since` lines | `git grep -E '@since' -- packages apps` | 1,494 in 229 files (721 in `packages/catalog/domain`, 714 in `packages/foundation/modeling`, the kit) |
| `@example` / `@param` / `@returns` / `@typeParam` | same | 974 / 108 / 67 / 15 |
| `@see` / `{@link` | same | 7 / 262 (three of the `@see` are in vendored components and patches) |
| Lines with `= dual(` or `dual<` in `src` outside the kit (`@beep/types`, `identity`, `utils`, `schema`) | `git grep -E '= dual\(\|dual<' -- packages apps \| grep -vE '^packages/foundation/(modeling/(utils\|schema\|identity)\|primitive/types)/' \| grep -E '^[^:]*/src/' \| wc -l` | 1,520 (1,282 of them `= dual(`) |

The law headers themselves carry the provenance Benjamin worries about: "Benjamin's standing rule; goals/atoms"
(`Laws/Tags.check.ts:4`), "decision of 2026-12-01 ... goals/quality-shortlist-build, part 1"
(`Laws/LoopLaws.check.ts:2-3`). And the standard asks for it: "the decision it records, and why"
(`docs/building.md:231`).

`@category` is written far outside the model blocks the standard allows (`docs/building.md:243-245`): 1,262 lines in
`packages/tooling/tool` alone. The top values are `models` 951, `schemas` 632, `rules` 544, `configuration` 241,
`utilities` 125 (`git grep -h -o '@category .*' | sort | uniq -c`).

### What Effect does, for the rules Benjamin named

- **Section headers.** In `effect/src/Schema.ts`, 307 blocks carry at least one of **When to use**, **Details**,
  **Gotchas**, **Example**; every one of the twelve commonest sequences keeps that order, each section optional
  (`D` 153, `DE` 27, `WDG` 24, `WD` 24, `W` 18, ...; awk over the file). beep-effect already holds the closed list
  and the order as a schema: `JSDocSectionName = LiteralKit(["When to use", "Details", "Gotchas", "Example"])` and
  `jsDocSectionOrder` (`beep-effect/packages/tooling/library/repo-utils/src/JSDoc/JSDocSections.ts:346`, `:412`), read
  with ts-morph by a 1,872-line inventory (`.../commands/Quality/internal/JSDocDocumentationInventory.ts:28`).
- **Overloads.** Effect does not give each overload of a `dual` its own block: an indented `*/` followed by a
  signature line occurs 0 times in `Effect.ts`, `Schema.ts`, `Array.ts` and `Option.ts`, which hold 112, 9, 82 and
  27 `export const X: {` declarations (`grep -cE '^export const [A-Za-z0-9_]+: \{'` over each file). `Effect.mapError` has one block over its two signatures
  (`Effect.ts:3900-3901`). Benjamin's wish goes past Effect's practice.
- **Tags.** `Schema.ts` has 175 `@see`, 574 `{@link`, and 0 `@param`, 0 `@returns`, 0 `@typeParam`, 0 `@example`
  tags; its examples are **Example** sections with fenced code. Benjamin's wish for consistent `@param`, `@returns`
  and `@typeParam` also goes past Effect's practice.
- **docgen's checker** has three switches, `enforceDescriptions`, `enforceExamples`, `enforceVersion`
  (`effect/packages/tools/docgen/src/Configuration.ts:69-80`), and type-checks examples, running them only when
  `runExamples` is set, which defaults to false (`src/Core.ts:138-147`, `Configuration.ts:87-90`). It does not resolve
  `{@link}` targets (`grep -n "@link\|resolve" src/Parser.ts`: nothing).
- **Effect runs its examples as tests with a second tool.** `@effect/doctest` ("Runs TypeScript documentation examples
  as Vitest tests", `effect/packages/tools/doctest/package.json:6`) is a Vitest plugin; `vitest.docs.ts` runs it with
  `includeSource` over every package's `src`, as `pnpm doctest` (`effect/package.json:22`). The examples opt in by
  their fence, ` ```ts import.meta.vitest ` (`Effect.ts`, the `mapError` block above line 3899). That is the nearest
  precedent for "an example must type-check and run".

## Part B: three piles

### Pile 1: decidable by a syntax-tree law

Each would be a law in `Laws/` (oxc-parser for syntax and comments, TypeScript's checker where a symbol must
resolve), with a ledger of today's places that only falls. oxlint's `jsdoc` rules could hold two of them, but the
repository's own laws read `dual` and the kinds, which oxlint does not.

| Rule | Mechanism | Tool | Today's places |
| --- | --- | --- | --- |
| Every export has a block | Export node with no leading JSDoc comment | repo law (oxc); docgen's `enforceDescriptions` would also do | 256 in src |
| Section headers from the closed list, in order | Parse `**Header**` lines in a block; compare with `LiteralKit` and an order record | repo law, porting beep-effect's `JSDocSections.ts:346-412` | not counted |
| Tag names from a closed list, tags after the prose, in a fixed order | Block's tag sequence against a list | repo law; oxlint `jsdoc/check-tag-names` covers names only | not counted |
| `@since` format (or its absence, see questions) | Regex on the tag's text | repo law; docgen `enforceVersion` for presence | 1,494 lines |
| `@category` from a closed list | Tag text against a `LiteralKit` | repo law | 74 distinct values today |
| Every overload of a `dual` has its own block | The declared type's call signatures (or the `dual<` type arguments) each with a leading JSDoc comment | repo law, same syntax reads as `dual:check` | up to 1,520 `dual` lines in src outside the kit; Effect does 0 |
| `@param` names match the signature, one per parameter | Compare tag names with the parameters of the signature the block sits on | repo law (curried and `dual` forms need it); oxlint `require-param`, `require-param-name` for plain functions | 108 `@param` today |
| `@link` and `@see` resolve to a real export | `checker.getSymbolAtLocation` on the JSDoc link name | repo law on TypeScript's checker (precedent: `promises:check`) | 269 lines (262 `{@link`, 7 `@see`) |
| No date, pull request number, goal, step, exploration or person's name in a comment | Regexes over comment text from the parse | repo law | 652 / 15 / 300 / 236 / 108 / 394 lines |
| No commented-out code | Parse each `//` run and block body with oxc; refuse when it parses as statements | repo law | regex `//\s*(const\|let\|import\|export\|return\|if (\|yield*\|await) ` finds 7, all prose continuing a sentence ("// import was confirmed"), so 0 real: a regex is not enough, a parse is |
| A repository path in a comment exists | Extract `packages/...`, `apps/...`, `docs/...` paths; test the tree | repo law | 233 distinct paths, 26 missing; at least one truly stale: `packages/catalog/domain/test/ReviewFold.property.test.ts:7` names `packages/catalog/web/test/ReviewModelFold.fold.test.ts`, now under `test/Review/`. Most of the 26 are inputs in `@example` lines (`packages/x/src/a.ts`, `Laws/internal/ledger.ts:640`) or git-ignored generated files, so the law reads prose and leaves `@example` bodies out |
| An example type-checks and runs | Extract fenced code from **Example** sections into a git-ignored generated test file, as `encoded:write` writes `test/Encoded.types.test.ts` before the type-check (`docs/laws.md:192-194`) | repo command plus the package's vitest; Effect's `@effect/doctest` Vitest plugin (` ```ts import.meta.vitest ` fences) is the closest precedent, docgen's `Core.ts:138-147` (type-check only unless `runExamples`) the other | 974 `@example` lines; `throw:check` and `try:check` already read examples (`docs/commands.md:161-163`) |

### Pile 2: needs judgement

| Question | Who answers | Why there |
| --- | --- | --- |
| Is the example meaningful (a real value, the case a reader needs) | loop lens; reviewer agent on the pull request | Depends on what the export is for |
| Does the comment justify behaviour that should be fixed instead | a trait (advisory, deterministic model) | A stable rule with a breach and a kept example, the shape of `research/04-the-five-traits.md:35-61`; the decision model answered the same on two runs |
| Could the code say it (a name, a type, a schema check) | a trait, beside crispen's | Same shape; overlaps crispen rung 1 ("schema carries the invariant") |
| Does the prose still match the code | loop lens with a verifier, fed by the staleness queue (Part C) | Needs both texts and the diff since the block was written |
| Is the `@category` right for this export (once the closed list exists) | generation where the kind decides it; a lens otherwise | See pile 3 |

A trait fits only a rule no law can decide (`explorations/traits/BRIEF.md:80`), is advisory and is never in CI
(`goals/traits/SPEC.md:24`): the second and third rows match that; the fourth does not, because it needs history.

### Pile 3: removable by generation

| What | Source it is generated from | Precedent |
| --- | --- | --- |
| A schema's doc | its `.annotate({ description })`, already required (`docs/building.md:232-234`) | `docs/commands.md` is written from each command's annotation (`Docs/Docs.command.ts:85`) |
| `@category` | the module kind of the file (`Laws/Kinds.schema.ts`, the layers and endings, `docs/laws.md:439`) | `block-files:check` already reads the kinds |
| `@since` | a package version, if packages publish | none here: no package publishes (e.g. `packages/review/package.json:3-4`, `"version": "0.0.0"`, `"private": true`) |
| Tag block skeleton (`@param` per parameter, one block per overload) | the signature | a codemod command, landing as a sweep (`docs/standards/sweeps.md:16-29`) |
| Alchemy domain blocks | the domain's annotations | not read for this report (research 05's subject) |

A generated part is never written by hand, so it never goes stale and no loop reviews it.

## Part C: the out-of-band loop

### A staleness score, tried

The idea: a block is suspect when the code under it changed after the block did. For each export with a block,
`git blame --line-porcelain` gives the newest author time of the block's lines and of the code's lines (to the next
blank line); the gap is the score.

- **Five exports** (`Counts.value.ts:101`, `:66`, `Catalog.rules.ts:205`, `Laws/internal/ledger.ts:182`,
  `Actor.context.ts:26`): the gap is 0 days for all five, with plain blame and with `-w -M -C -C`. `git log -L` on
  each range lists 1 or 2 commits.
- **Why.** The repository's history starts 2026-11-18 (`git log --reverse --format=%ad | head -1`), 15 days ago, and
  files are split and moved often: `Counts.value.ts` has one commit, the split of 2026-12-01
  (`git log --follow`: 1); `-C -C` traces its lines back to 2026-11-29. A move rewrites block and code together, so
  it resets both.
- **On a whole folder.** Over `Laws/internal/*.ts`, 423 exports with a block right above were scored in 32 s, about
  75 ms each: 100 had code newer than the block, 60 by a day or more, the widest by 12 days.
- **Does a high score mean stale?** The widest, `judge` in `Laws/internal/effectImportsJudge.ts:167-170`: its block
  ("`taken` says whether a name is bound by something else in the file") dates from 2026-11-19, its signature's
  types from 2026-12-01 (`git blame -L 167,180`). The block is still true; the change was to the types of other
  parameters. So the score ranks a queue; it does not find stale docs by itself.

The score is computable and cheap: all of src (5,858 blocks) would take about 7 minutes at that rate. Its signal
will strengthen as history lengthens and weakens at every split.

### Four shapes

| Shape | Where it runs | Cost | Strength | Weakness |
| --- | --- | --- | --- | --- |
| A. A docs lens in the package quality loop | workstation, the quality loop's rounds | A round is four reviewers, a verifier and a fixer per package; 27 packages | Its review, verify, fix and stop rules worked across 27 packages (28 pull requests) | The driver is not in the repository, so it is rebuilt either way; the loop is finished and was a one-off pass, not upkeep |
| B. A scheduled agent opening small pull requests per package | CI cron or a cloud scheduled task | No CI job reads a model key for review; the only one, `OPENROUTER_API_KEY`, is scoped to the production deploy (`deploy.yml:260-271`), so a scheduled job needs a new secret or scope, and spend in CI | Runs without anyone present | Each pull request still needs Benjamin's merge authorization; CI's red jobs block the gate; commands-only means the driver is a `beep` command anyway |
| C. A changed-files reviewer on every change | before a commit (Traits, advisory) or on the pull request | Traits: about a cent for 24 files (`BRIEF.md:19-21`) | Catches drift at the moment the code changes | Sees only touched files; stale docs in untouched code stay |
| D. The staleness score feeding a queue | a `beep docs stale` command, anywhere | 75 ms an export, no model | Orders the work; no model spend to find candidates | Ranks, does not judge (the `judge` case) |

### How the loop avoids churn

- **A block is reviewed against a code hash.** The loop records, per export, a hash of the code and of the block at
  the last review that found nothing. It does not review the block again until the code's hash changes. Without this a
  model re-words a correct block every round.
- **Only a confirmed finding is fixed.** The quality loop's verifier stage (`verdicts.json`, `confirmed` or
  `refuted`) is kept; a fixer may rewrite only the blocks a confirmed finding names.
- **The stop rule** of the quality loop: a package stops at the first round with no fix finding or after round 4
  (`PLAN.md:90-92`).
- **What a law or a generator holds, no lens touches.** Piles 1 and 3 come first, so the lens's prompt covers pile 2
  alone.

### Keeping its pull requests small and mergeable

- One package a pull request, as the quality loop did (`SPEC.md:48`), capped at a number of blocks (say 40) so a
  reviewer can read it.
- Generated changes (pile 3) go as sweeps, a command's output with `--sweep`, one at a time, merged the same hour
  (`sweeps.md:23-26`); a model's rewrites are not sweeps (`sweeps.md:38-41`) and open normally.
- Merged through `bun run beep pr merge <n> --wait --head <sha>`; a standing authorization like the quality loop's
  (`SPEC.md:53-55`) is Benjamin's to give.
- A comment-only change in `.ts` files still runs CI's code jobs: the change classifier skips work only for
  documents (`ci.yml:63-64`, `:107-109`: `documents=true` only when a pull request changes documents only), so each
  pull request costs a full run. Batching per package keeps the run count to
  one a package.

### Which pool it spends

- Finding candidates: the staleness command and the laws, no model.
- Judging (is it stale, does it justify a defect): a deterministic classifier where a trait can state the rule
  (pplx-decider, advisory); otherwise Claude Opus 5.5 as the verifier, since a wrong "stale" verdict causes the churn.
- Rewriting confirmed blocks: volume work, Codex `gpt-6.2-sol` medium or Junie while JetBrains credits last, with
  Opus as the fallback the quality loop used when Codex ran out (`PLAN.md:173-179`).

### Recommended shape

D feeding A's pipeline, as a command, plus C at commit time:

1. Laws first for pile 1, each with a ledger of today's places, and the generators of pile 3 as commands landing as
   sweeps. That removes most of what a model would otherwise argue about.
2. `bun run beep docs stale` (no model) writes the queue: exports whose code hash moved since their last clean review,
   ranked by the blame gap.
3. `bun run beep docs loop <package>` runs the quality loop's round on the top of the queue for one package, with one
   documentation lens (pile 2), the verifier on Opus and the fixer on Codex or Junie; it records each clean block's
   hash; it opens one pull request.
4. At commit time, Traits checks the two judgement rules that fit a trait, advisory, as the traits goal sets it up.

It runs on the workstation, not in CI: no model key in CI today, and the merge needs Benjamin's authorization either
way. A scheduled run can come later, once the command exists.

## What I did not read

- The quality loop's driver: not found in the repository or in `ql-small-a/.scratch/ql/` (only its outputs); I
  stopped a filesystem search after 150 s.
- `goals/package-quality-loop/held.md`, `shortlist.md`, `beep-effect.md`; traits research 01 to 03; the 24 traits
  decision files; `explorations/fallow/`; the skill's `references/` files.
- `ci.yml`, `deploy.yml`, `reference.yml` and `proofs-nightly.yml` past the lines cited.
- beep-effect's docgen extension (located at `beep-effect/packages/tooling/tool/docgen`, not read),
  `.patterns/jsdoc-documentation.md` (484 lines, not read) and all of `JSDocDocumentationInventory.ts` past its
  imports.
- `Schema.ts` lines 10280-10296 and 10455-10490; Alchemy's annotations; effect ui.
- Which oxlint `jsdoc` rules understand `dual` or curried signatures: not tried.
- Whether docgen reads a block per overload signature: not checked.

## Questions for Benjamin

1. **Provenance in comments.** You named dates and paths as what goes stale (`CAPTURE.md`), yet
   `docs/building.md:231` asks a block for "the decision it records, and why", and 652 comment lines carry a date,
   394 your name, 300 a goal (commands in the census table). Options: (a) a law refuses dates, names, goals, steps and
   pull request numbers in comments; the why stays as a rule in plain words, and the decision lives in its decision
   file and the commit (Recommended: these are what go stale, and the decision files already hold them); (b) allow
   one `@see` to a decision file, which the path law checks exists; (c) leave the standard as it is.
2. **What an overload's block holds.** You asked for each overload of a `dual` documented separately (`CAPTURE.md`);
   Effect does not (0 in four modules, 230 overloaded exports), and src outside the kit has 1,520 `dual` lines.
   Options: (a) exported duals only: each signature gets its own block, one shared first sentence plus an
   **Example** in that signature's form, the skeleton generated by a command landing as a sweep and held by a law with
   a ledger (Recommended: it is what you asked, a hover shows the signature's own block, and the generator keeps the
   cost to one sweep); (b) the same on every `dual`, internal ones too; (c) exported duals only, written by hand and
   judged by the loop's lens, no generator.
3. **What "consistent `@param`, `@returns`, `@typeParam`" means.** Effect's `Schema.ts` has none; here there are 108,
   67 and 15. Options: (a) required on every exported function, generated as a skeleton and law-held (Recommended: a
   closed, checkable layout is what makes the reference site consistent, and a law can hold "every" but not
   "where needed"); (b) only where a name does not say it, judged by a lens.
4. **`@since`.** You asked for consistent `@since`; no package publishes (`packages/review/package.json:3-4`:
   `0.0.0`, private), and 1,494 lines carry one. Options: (a) drop it until a package publishes, by a sweep
   (Recommended: a version nobody released tells a reader nothing); (b) generate it from the package's version once
   packages are versioned; (c) keep it on model blocks only, as `docs/building.md:243-245` says.
5. **Where the loop's review state lives.** Options: (a) committed, a `ledgers/docs-reviewed.json` per package keyed
   by export with the code hash (Recommended: every session and CI sees it, and it is what stops a block being
   reviewed again); (b) outside the repository, in the workstation's state, so no pull request carries it.
6. **Who merges the loop's pull requests.** Each merge needs your say-so (`CLAUDE.md`). Options: (a) a standing
   authorization to merge through `bun run beep pr merge <n> --wait --head <sha>` when green, for loop pull requests
   whose diff changes comments only (Recommended: the quality loop ran 28 pull requests on such an authorization,
   `SPEC.md:53-55`, and a comment-only diff cannot change runtime behaviour, though the laws that read doc examples still gate it); (b) you merge each one; (c) the loop opens them
   as drafts and you batch-merge weekly.
