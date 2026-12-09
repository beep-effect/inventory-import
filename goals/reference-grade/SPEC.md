---
type: Goal
title: "Reference grade"
description: Every measure of the rating of 2026-11-30 at 10, for a repository other projects' agents read as the example, from a main that stays green and a reference point CI moves, to typed values that are always valid, a map generated from the structure and fresh agents who pass the laws on a first change.
status: active
from: explorations/ideal-architecture
---

# Reference grade

Benjamin asked on 2026-11-30, at the end of a session that rated the repository at `29c0ac0c`: "Make a goal to fix
all the issues to get this repository to a 10/10 in your view." He said the same day what the repository is for: the
take-home is finished, and it is kept "to create an exemplary example of an ideal codebase for reference by my agents
working in other projects". So this goal has no brief (a goal he asks for by name needs none:
[ideal-architecture DECISIONS.md](../../explorations/ideal-architecture/DECISIONS.md), "goals without a brief"), and
it is judged as a reference, not as a product. [PLAN.md](PLAN.md) has the steps.

The rating was one agent's reading in one session: what was read and run is under [Baseline](#baseline). It did not
read the earlier review that [repository-acceptance](../repository-acceptance/SPEC.md) answers, and its measures are
its own.

## Objective

Each measure below is a 10 at one commit that the reference point names, re-rated by reviewers who did not write
this goal. One measure is the exception Benjamin decided: dependency risk closes at its ceiling.

| Measure | At `29c0ac0c` | What a 10 is |
| --- | ---: | --- |
| Domain modelling and import correctness | 9 | One system of record for the review's acts, with no bridge between two. Every line of "Known wrong or missing" fixed, or accepted by Benjamin in a decision. |
| Type and schema discipline | 8 | A value typed as a schema's class is valid wherever it is held. A failure made a defect is one a rule names. No check is turned off in code of ours. |
| Test depth | 9 | No test fails on an unchanged tree. Mutants are sampled in every package that holds rules, not three. The nightly proofs pass a week running. |
| Automated enforcement | 9 | What the checks refuse cannot reach `main`: no merge lands on a red or unfinished run. |
| Trunk health | 4 | Twenty push runs of `main` in a row pass, and a reference point moves only on a run that passed. |
| Documentation and decision records | 8 | An agent from another project is told where to start, what to copy and what is archive, by a page a command writes from the structure. Every rule of a standard names its check, or says a person judges it. |
| Fit to purpose as a reference | 7 | Nothing at the reference point is half moved. What another project can take with the kit is written down, law by law. |
| Approachability for an agent | 8 | Measured, not read: fresh agents make a named change and pass the laws, and every refusal they met said what to write. |
| Dependency and platform risk | 6 | Alchemy comes from a published release and `vendor/alchemy` is gone. That is the library's to bring about, so this goal takes the measure to its ceiling and closes there: a command says when a release can replace the pin, and a note says what the way out is. |
| The person's experience | not rated | The messy sample walked in a browser at the reference point, from Upload to a take-back and a second import, at 1440 and 375 px, with what was read written down. |

## Baseline

Measured at `29c0ac0c` on 2026-11-30, over the 1,342 code files under `apps/` and `packages/` that are not tests
(about 255,000 lines). Two numbers the session first reported were wrong and are corrected here: it counted 10
`as any`, all of them the words "as any" in comments, and it counted 152,000 lines of markdown without saying that
most of it is research.

- **Unchecked values.** 163 places pass `disableChecks: true` to a constructor: 46 in `catalog/web`, 46 in
  `catalog/domain`, 44 in `catalog/host`, 14 in `foundation/modeling`, 13 elsewhere. The rule that allows it is R6 of
  [shape-rules](../shape-rules/SPEC.md): "where the data is not validated yet". No law reads which of the two
  constructors a place may use.
- **Defects.** 209 uses of `Effect.orDie` or `Effect.die`: 68 in `catalog/host`, 27 in `catalog/domain`, 24 in the
  repository's CLI, 20 in `access/host`, 16 in `apps/inventory`, 11 in `catalog/web`, 43 elsewhere. No standard says
  which failures may become a defect.
- **Checks turned off.** 22 comments turn a linter's or the compiler's rule off: 20 in the vendored components of
  `@inventory/ui`, 1 in `@inventory/form`, 1 in the CLI. 15 `as unknown as`: 7 in those components, 8 in the `@beep`
  kit. No `as any`, and no `TODO`.
- **`main`'s runs.** Of the push runs of CI on `main` from 2026-11-29 to 2026-12-01 that finished, 27 passed and 21
  failed. The jobs that failed: "Check, test and build (all but the two longest)" 11 times, "The search of the model"
  7, "Two reviewers on one draft" 4, "Slow tests and the data grid" 4, "The root laws" 2, the model against the
  review region 2. At `29c0ac0c` `bun run check` in `packages/catalog/domain` failed on
  `test/TakeBackHosted.test.ts(61,26)`.
- **`main`'s rule.** `packages/infra/src/GitHub.stack.ts` requires two checks, does not ask a branch to be up to date
  (`strictRequiredStatusChecksPolicy: false`) and lets an admin bypass always. Two branches that each pass can fail
  once both are in.
- **A reference point.** 13 tags, none of which follows a passing `main`.
- **Mutants.** `mutants:sample` runs in `catalog/domain`, `usage/domain` and `patches`. The nightly proofs failed on
  2026-11-30 after five passes.
- **Known wrong.** [DECISIONS.md](../../DECISIONS.md), "Known wrong or missing", has 18 lines.
- **Documents.** `docs/` is 9,700 lines and `CLAUDE.md` 197: what an agent here works from. `explorations/` is
  84,000 and `goals/` 28,000, 32 of its 41 goals done: the archive. Nothing tells an agent from another project which
  is which.
- **Alchemy.** 19 packages of one commit, `449ba5c`, kept as files, for `@alchemy.run/domain`'s blocks that exist
  only on the library's `main` ([vendor/alchemy/README.md](../../vendor/alchemy/README.md)). The repin was rehearsed
  ([repository-acceptance](../repository-acceptance/PLAN.md), step 2). The session found no check that says when a
  published release holds what the pin is kept for.
- **Not run.** The app was not opened. Type-check and tests ran in two packages only.

## Non-goals

- Nothing a person sees changes, except where a line of "Known wrong or missing" is fixed.
- No less of the tooling, the laws or the goals: as a reference they are what is delivered.
- Not the work other goals own. The review's acts on the model, and so the end of the bridge "D1 wins and it is
  logged", are [alchemy-domain-uptake](../alchemy-domain-uptake/SPEC.md)'s. The two reviewers, the staging import and
  the fresh-clone start are [repository-acceptance](../repository-acceptance/SPEC.md)'s. A real person's session is
  [person-session](../person-session/SPEC.md)'s. The packages still to walk are
  [package-quality-loop](../package-quality-loop/SPEC.md)'s. A faster run is [ci-speed](../ci-speed/SPEC.md)'s. This
  goal waits for them and links to their evidence.
- No move off Alchemy and no change of the pin for this goal's sake. The bet is Benjamin's.
- No research moved or deleted. `explorations/` and the done goals stay where they are; their own indexes say what they are, and the map links them ([Benjamin, 2026-12-03](../../explorations/ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes.md)).

## Constraints

- A count that must fall is held by a law with a ledger before anyone lowers it, as
  [commands-only](../commands-only/SPEC.md) did: the law lands with today's places, and the ledger only falls.
- Everything run is a command (`docs/standards/commands-only.md`): the step that moves the reference point, the
  census commands and the map's writer are `*.command.ts` files, with their schemas first.
- The map is written from the structure, never by hand: the module kinds, the laws' registry and the standards'
  rules are its source, and `bun run beep docs check` refuses a map that is behind them. A page of prose that repeats a
  law is what this goal removes, not what it adds.
- A trial's agent starts with a fresh clone and no memory of this repository: no session history, no memory folder.
  What it met is recorded as it happened, the failures too.
- Benjamin decides changes to `main`'s rules and to the standards. Agents apply decided repository settings and
  deploy the GitHub stack under the [standing deploy decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-deploy-and-configure-all-but-production.md). Agents merge their own green pull requests under the
  [standing merge decision](https://github.com/beep-effect/inventory-import/blob/09580b61bf5a0ae521cc4c04bceb5c838d0411cc/explorations/agent-autonomy/decisions/2026-12-04-agents-merge-through-the-gate-when-green.md).
- Each step is its own branch from `main` and its own pull request.

## Acceptance

- [x] **`main` is green.** Twenty push runs of CI on `main` in a row pass, each merge in that stretch made by the
      merge queue and none by the admin bypass: `gh run list --branch main --workflow CI --event push`, and the plan
      names the runs. The earlier 22 passed. The [December 5 bypass](history/2026-12-04-live-queue-merge-runs.md#december-5-temporary-bypass) reset the current count.
- [x] **The queue holds.** `main`'s ruleset has the merge queue, the required checks run for the queue's own event,
      and a planted pair of pull requests that each pass and fail together is refused by it: the stack's test, and
      the pair's run.
- [x] **Each failing job has its cause written down**, as a flake, a limit under load or two branches that met, and
      each flake is fixed or its test rewritten. The [plan's audit](PLAN.md#step-2-why-main-failed) found no flakes in
      its baseline CI window. The [live queue receipt](history/2026-12-04-live-queue-merge-runs.md) records the later
      streak resets, including the review grid timing failure fixed by #1060.
- [x] **The reference point moves forward after CI passes.** A passing push run advances it and a failing run
      leaves it in place. The ruleset refuses deletion and rewrites, with no bypass
      ([decision](../../explorations/ideal-architecture/decisions/2026-12-03-the-reference-point-moves-forward-only.md)).
      The plan records the command's test, the runs and the ruleset evidence. The two denials were exercised
      against a [matched isolated fixture](history/2026-12-04-reference-ruleset-refusals.md), as Benjamin chose.
- [x] **A typed value is valid.** `docs/standards/schema-first.md` has the rule Benjamin chose (decode or prove),
      `bun run check` runs a law that refuses an unchecked constructor anywhere but on a value just decoded or read
      from storage through a schema, and its ledger is empty. Each place where a refusal now comes earlier than the
      check it reached before is listed in the plan.
- [x] **A defect is a decision.** A standard says which failures may become a defect, a law reads every `orDie` and
      `die` against it, and its ledger is empty.
- [x] **No check is turned off in our code.** Outside the vendored components and the kit, no comment turns a rule
      off and no `as unknown as` remains; the kit's eight are in
      [package-quality-loop's list for beep-effect](../package-quality-loop/beep-effect.md).
- [x] **Mutants are sampled wherever rules live**: every `*-domain` and `*-contract` package and `@inventory/review`
      has `mutants:sample` in `bun run beep check proofs`, each survivor killed or named with its reason.
- [ ] **The nightly proofs pass seven nights in a row**: `gh run list --workflow proofs-nightly.yml`.
- [x] **"Known wrong or missing" is settled.** Each of the 18 lines is fixed and seen, accepted by Benjamin in a
      decision, or owned by a named goal that is done: the plan's table.
- [x] **The map is generated.** `docs/map.md`, linked from `docs/reference.md` ([Benjamin, 2026-12-03](../../explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md)), names what each module kind holds, the one file to
      copy and the law that holds it. An unused kind may say `none yet` ([Benjamin, 2026-12-04](decisions/2026-12-04-allow-none-yet-for-unused-module-kinds.md)).
      The map links the goals' and explorations' indexes, which say which folders are archive ([Benjamin, 2026-12-03](../../explorations/ideal-architecture/decisions/2026-12-03-the-map-names-no-goal-or-exploration-and-links-their-indexes.md)).
      `bun run beep docs check` refuses a planted stale line.
- [x] **Every rule names its check.** Each rule of `docs/standards/` names the command that holds it or says a
      person judges it; `bun run beep docs check` refuses a rule with neither.
- [x] **What another project can take is written down**: each law and each standard is in the kit, offered to
      beep-effect, or named as this app's own, with none unsorted.
- [x] **Alchemy has a way out on paper and a signal.** A command says whether the newest published release holds
      every block the code imports, and `vendor/alchemy/README.md` says what is done on the day it does.
- [x] **The walk.** At the reference point, in the headless browser: the messy sample from Upload to Confirm, the
      result's counts against the stored items, a take-back, the same file a second time, and the review at 375 px.
      What was typed and read is in the plan; each thing wrong is fixed or is a line of the table above.
- [x] **Three trials inside.** Three fresh agents each make one named change in a fresh clone at the reference point
      (a field on an item end to end, a new rule of the review with its proposal, a new context made with
      `create-package`). Each reaches `bun run check` passing without help, and every refusal it met named what to
      write; a refusal that did not is fixed and the trial run again.
- [x] **One trial outside.** In a repository made with `create-beep-app`, a fresh agent told only to follow this
      repository's reference builds one context there, and the laws the kit carries pass on it. See the
      [outside application's receipt](history/2026-12-04-hosted-readback.md#outside-application-trial).
- [ ] **The re-rating.** Reviewers in sessions of their own, who did not write this goal, rate the reference
      point's commit on these measures. The goal closes when each is a 10 and dependency risk is at its ceiling,
      and the closing note says that measure is below 10 and why.
- [ ] PLAN.md says what was done, what was checked and what was not.

## Decisions

Benjamin's answers of 2026-11-30, each the option the agent recommended:

- [A merge queue keeps main green](../../explorations/ideal-architecture/decisions/2026-11-30-a-merge-queue-keeps-main-green.md)
- [An unchecked value is decoded or proved](../../explorations/ideal-architecture/decisions/2026-11-30-an-unchecked-value-is-decoded-or-proved.md)
- [Reference grade closes at Alchemy's ceiling](../../explorations/ideal-architecture/decisions/2026-11-30-reference-grade-closes-at-alchemys-ceiling.md)
