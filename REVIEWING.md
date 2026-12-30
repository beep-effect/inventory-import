# Reviewing this repository

People operate this repository. Agents write its code. This page is for anyone about to judge it, and for
the agent they send.

## What it is

- **A workspace for coding agents.** I decide what gets built and which rules hold. Agents write the
  changes. Hooks, the type check, the [repository laws](docs/laws.md) and CI refuse a change that breaks a
  rule.
- **A reference.** Agents in my other projects read it at the branch [`reference`](docs/reference.md) to
  see how a thing is built here.
- **A worked example.** The app is a bulk inventory importer. It began as a one-hour interview take-home.

It is far larger than an importer needs: 138 goals, about 2,300 recorded decisions and 122 packages on
2026-12-29. That is what the agents work from. Measured as a product against its feature list, it is
oversized. I do not measure it that way.

## What I claim

1. An agent that has never seen this repository can make a correct change and verify it, and I do not
   have to read the patch to trust it.
2. A change that breaks a rule is refused where the agent can see it, and the refusal says what to write
   in its place.
3. This many rules would slow a person down. They cost an agent little, because the checks hold the rules
   and the agent does not have to remember them.

The measure is [time to certainty](README.md#time-to-certainty): the time from an edit to evidence that the
change does what was asked and follows the rules. Two decisions say how I apply it:
[the clock starts at the edit](explorations/ideal-architecture/decisions/2026-12-16-time-to-certainty.md),
and [onboarding is judged by a new agent's first verified change](explorations/ideal-architecture/decisions/2026-12-16-judge-onboarding-by-a-verified-change.md).
Setup trouble that slows that first change counts against the repository.

## What would show I am wrong

- **A new agent cannot verify a first change in good time.** Three agents tried in fresh clones on
  2026-12-15. [The record](goals/reference-grade/history/2026-12-15-inside-trials.md) includes the reruns
  and the hour and a half the full check took with nothing cached. All three passed in the end, one of them
  on its seventh run. No trial with a fresh agent is recorded since. On 2026-12-29 the checks of a pull
  request that changes code answered in a median of 6 minutes 41 seconds, where they had taken 14 minutes 19
  ([reading](goals/check-selection/history/2026-12-29-the-verdict.md)). Those are the checks the change
  selects, run side by side, over 27 runs in five hours. They are not the full check on an empty cache.
- **A wrong change passes.** It has. On 2026-12-15 a reviewing agent found two workflow defects behind a
  goal whose completion check had passed, and a deliberately broken history that every package test
  accepted. The [request that followed](goals/verification-evidence/SPEC.md#request) names all three.
  Both defects were repaired the same day ([#1877](https://github.com/beep-effect/inventory-import/pull/1877)),
  and a history broken in that way now fails a test
  ([closing page](goals/verification-evidence/history/2026-12-29-closeout.md#the-two-pilots-and-their-controls)).
  On 2026-12-16 another review found that two opposing submissions could both run their actions
  ([#2078](https://github.com/beep-effect/inventory-import/pull/2078)). That pull request repaired it the
  same day: submissions to one run now wait for each other. This holds inside one running instance, not
  between two.
- **A check wastes time, misleads the agent or misses the defect it names.** Show the example.
- **A rule buys nothing.** I cannot yet show which rules prevent defects. See the last table.

## What I look at in place of the patch

- **Decisions.** A product or architecture question reaches me as a dialog with options and a
  recommendation. My answer is stored as a file. `bun run beep decisions list --against <packet>` prints
  the ones where I chose against the recommendation.
- **Goals.** Each has a `SPEC.md` with its success criteria and a `PLAN.md`. A goal is done when
  `bun run beep goals done <slug>` prints `complete`, and not before.
- **The pull request.** Its body says what changed, what was checked and what was not. It merges through
  `bun run beep pr merge`, which refuses while `main` or the pull request's own run is red.
- **The screen.** A change a person sees is done when someone saw it on screen and wrote down what they
  typed and what they read.

## Measure it yourself

Counting files will tell you less than running one of these.

- Clone at `reference`, hand a fresh agent a small change, and time it from the first edit to a passing
  check.
- Plant a mistake and see what refuses it, how long that takes and whether the message names the repair.
  Try a whole-package import from `"effect"`, then a guard with its condition inverted.
- Run `bun run beep goals done <slug>` on a goal and compare what it says with what you find.
- [Run the app](README.md#run-it) and import the messy sample.

## What is weak today

| Weakness | Evidence | The work |
| --- | --- | --- |
| Refusals are fast at the edit and still slow in CI | On 2026-12-10 the first failing job of a pull request answered in a median of 6.3 minutes ([baseline](goals/back-pressure/history/2026-12-10-baseline.md)). On 2026-12-29 a late refusal was read in a median of 1 second, but over two hours and mostly for type errors ([reading](goals/back-pressure/history/2026-12-29-the-after-reading.md)). Tests, proofs and the Fallow reviews still answer only in CI | [five-minute-jobs](goals/five-minute-jobs/SPEC.md) and [check-relevance](goals/check-relevance/SPEC.md). check-selection and back-pressure are done |
| The checks prove form better than behavior, most of all in new packages | The workflow defects above. A package can now enroll its rules, and CI then refuses it when a named check is missing or a planted fault survives. Two are enrolled, the workflow foundation and the catalog domain ([list](verification/domains.json)). Enrolling a new package is a [step its author takes](docs/standards/new-packages.md#verifying-a-domain) | None. verification-evidence is done, and [its closing page](goals/verification-evidence/history/2026-12-29-closeout.md#what-is-not-claimed) says what it leaves unproved |
| No evidence yet for which rules earn their cost | The loop that would show it had opened no proposal when its goal was dropped on 2026-12-29 ([closing note](goals/agent-loop/PLAN.md#closing-note)) | None. [The decision](explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped.md) |
| The app is small next to the machinery around it | The counts above | By choice. The [explorations](explorations/README.md) say where it goes |
| The stack rests on a beta of Alchemy | `2.0.0-beta.88`, built from the library's `main` at `9e728c6`, pinned and vendored under [`vendor/alchemy/`](vendor/alchemy/README.md) | A bet I made on purpose |
