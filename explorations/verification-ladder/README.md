---
type: Exploration
title: Verification ladder
description: Which of the techniques that turn agent judgment into deterministic checks this repository holds, which it lacks, and which gap is worth a goal, from a census of seven rungs and four scratch trials.
status: graduated
stage: graduated
next: "the goal take-back-agreement began on 2026-12-10; step 1 is recorded, and step 2 (say the split or mend it) is with the orchestrator."
---

# Verification ladder

Benjamin asked for one plan from three sources ([capture](CAPTURE.md)): his list of wanted work, a strategy note,
and a public post by Lauren Tan (2026-12-07, <https://x.com/poteto/status/2130046873268334977>) that names the
techniques behind the phrase "software factory". The post sorts them into seven rungs. Most of them move a
judgment an agent would make into a check that always gives the same answer; the few rules and skills that remain
must be measured.

The question of this packet: rung by rung, what does this repository hold, what does it lack, and which gap is
worth a goal?

## The rungs, as read on 2026-12-08

A first reading, from the goals and a search of the code. The
[census](research/01-the-ladder-rung-by-rung-and-checked.md) replaces it.

| Rung | Held | Not found |
| --- | --- | --- |
| 1 Codebase shape | Schema-first models, module kinds, safe fixes (`goals/safe-fixes`), dead-code removal (`goals/fallow`) | |
| 2 Static analysis | The laws of `bun run check`, Oxlint, Fallow, the boundary law | A type-aware lint pass |
| 3 Testing | Unit tests, property tests, mutation tests | Model-based, differential, contract and fuzz tests; property tests of a screen; component tests; benchmarks; bundle size |
| 4 Formal methods | Verify ([guide](../../docs/verify.md)): a solver proves the model's own rules from the code of `decide` and `evolve`, for every state and every input, and a search runs sequences of commands over several aggregates | A proof of anything a saga or a policy does: the confirm writer is left out of the search by name, and no rule covers two requests at once on the host or a stop partway through a take-back. No model checker of a protocol, no proof assistant |
| 5 Runtime | Telemetry (`goals/rich-telemetry`), failures said (`goals/failures-said`) | A generated verify skill, deterministic simulation, feature flags, canary releases |
| 6 Feedback loop | `goals/ci-plan`, `goals/check-selection`, `goals/turbo-remote-cache` | Evals |
| 7 Agent judgment | Traits, skills, `CLAUDE.md` | A measure of whether a rule or a skill improves an outcome |

## The trials

Three scratch trials, chosen by Benjamin with the packet
([decision](decisions/2026-12-08-one-packet-and-three-trials.md)):

1. A model of what Verify leaves out: the confirm writer and the take-back walk as a protocol across requests (two
   presses at once, a stop midway, a retry)
   ([decision](decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md)). It models nothing Verify
   already proves. It is written in Quint and checked with TLC
   ([decision](decisions/2026-12-09-trial-1-is-written-in-quint-and-checked-with-tlc.md)), and its traces are
   replayed on the real writer by a thin driver
   ([decision](decisions/2026-12-09-trial-1-replays-its-traces-on-the-real-writer.md)).
2. Bombadil, a property-based tester of web screens, on the import's screens.
3. A generated verify skill: a scripted way to start the app, drive one feature as a person does and keep the
   evidence. It follows the contract of pstack's `create-verification-skill` and is written into `.agents/skills`
   ([decision](decisions/2026-12-09-the-verify-skill-follows-pstacks-contract-in-the-agent-kit.md)).

A fourth, chosen after the three reported
([decision](decisions/2026-12-10-a-fourth-trial-stops-a-take-back-midway.md)):

4. A take-back stopped partway through its walk in the Workers runtime, then what is stored read back: every record
   still there or gone, and the take-back recorded only when the walk finished. It also writes the take-back journey
   the verify skill lacks ([decision](decisions/2026-12-10-the-take-back-journey-is-written-in-the-fourth-trial.md)).

A trial is done when it has been seen to fail on a broken variant of the code it guards.

## Research

| Report | What it holds |
| --- | --- |
| [01 The ladder, rung by rung and checked](research/01-the-ladder-rung-by-rung-and-checked.md) | What the repository holds on each rung, the best tool for each gap, the ranked gaps, the three trials, a draft of the rule evals and the census of stray Markdown. Three lanes; 95 of 307 claims read by sceptics: 89 confirmed, 5 corrected, 1 refuted. |
| [02 Trial 1: a Quint model replayed on the writer](research/02-trial-1-a-quint-model-replayed-on-the-writer.md) | The confirm writer and the take-back walk modelled in Quint and checked with TLC (229 states, four rules, each seen failing on a planted break), and 80 of its traces replayed on the real sagas: a deleted wait on `ItemRows` in the writer fails 39 of them, in the walk 19, and the code as it is passes. The same two deletions pass every existing test and Verify's search on hosted CI, so the gap is real; it gets two plain tests, and the replay no goal. |
| [03 Trial 2: Bombadil on the import's screens](research/03-trial-2-bombadil-on-the-imports-screens.md) | Bombadil v0.8.1 exploring the import's screens over `bun run beep infra dev` with `--instrument-javascript inline`: catches a planted `Ready` count break (`outcomesAddUp` and `importButtonSaysReady`) in 178 s / 418 states and passes the restored app in 6 minutes / 948 states (52 on review). Shrinking leaves 317 mostly-`Wait` actions after 20 minutes; no real defects found; not worth a goal yet. |
| [04 Trial 3: a generated verify skill](research/04-trial-3-a-generated-verify-skill.md) | `.agents/skills/verify-import` following pstack's contract plus a new `import-sample` CLI journey: launches a fresh Dev stack (4 s), drives the sample import to the Result step (34–38 s), catches a planted Result-count break in 48 s (`Imported 154` vs confirmed `155`, sum `199` vs `200`), and passes once restored. Worth keeping now; no separate goal needed. |
| [05 Trial 4: a take-back stopped midway](research/05-trial-4-a-take-back-stopped-midway.md) | A take-back stopped three ways on the Dev stack's Workers: the model Worker killed mid-walk, the request hung up mid-walk, and a refusing statement inside D1's write. D1's one batch stayed whole every time and a second press finished it; a planted split of that batch left 155 items behind with the take-back recorded, for good. A hang-up leaves the model taken back and D1 imported with nothing said. The new `take-back` journey passes in 53 s. No goal for atomicity. |

## Decisions

`bun run beep decisions list explorations/verification-ladder` prints them.

- [One packet and three trials](decisions/2026-12-08-one-packet-and-three-trials.md)
- [Stray Markdown is refused by a folder rule](decisions/2026-12-08-stray-markdown-is-refused-by-a-folder-rule.md)
- [Rule evals are designed here and built in agent-loop](decisions/2026-12-08-rule-evals-are-designed-here-and-built-in-agent-loop.md)
- [Trial 1 models only what Verify leaves out](decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md)
- [Trial 1 is written in Quint and checked with TLC](decisions/2026-12-09-trial-1-is-written-in-quint-and-checked-with-tlc.md)
- [Trial 1 replays its traces on the real writer](decisions/2026-12-09-trial-1-replays-its-traces-on-the-real-writer.md)
- [The Markdown law allows the twenty-seven files by pattern](decisions/2026-12-09-the-markdown-law-allows-the-twenty-seven-files-by-pattern.md)
- [The verify skill follows pstack's contract, in the agent kit](decisions/2026-12-09-the-verify-skill-follows-pstacks-contract-in-the-agent-kit.md)
- [Rule evals pilot on three runs and prune on five](decisions/2026-12-09-rule-evals-pilot-on-three-runs-and-prune-on-five.md)
- [Rule evals run on Harbor](decisions/2026-12-09-rule-evals-run-on-harbor.md)
- [Trial 1's two breaks are tried on the existing tests first](decisions/2026-12-09-trial-1s-two-breaks-are-tried-on-the-existing-tests-first.md)
- [The two waits get plain tests in the domain package](decisions/2026-12-09-the-two-waits-get-plain-tests-in-the-domain-package.md)
- [Bombadil specs are exempt from Effect source laws by file pattern](decisions/2026-12-09-bombadil-specs-are-exempt-by-file-pattern.md)
- [A fourth trial stops a take-back midway](decisions/2026-12-10-a-fourth-trial-stops-a-take-back-midway.md)
- [Agents reach the verify skill by its description and by "Look at it"](decisions/2026-12-10-agents-reach-the-verify-skill-by-description-and-look-at-it.md)
- [Trial 1's replay ends; the Bombadil spec stays, run on demand](decisions/2026-12-10-the-replay-ends-and-bombadil-stays-on-demand.md)
- [The take-back journey is written in the fourth trial](decisions/2026-12-10-the-take-back-journey-is-written-in-the-fourth-trial.md)
- [A take-back cut off between its two writes gets a goal](decisions/2026-12-10-a-hung-up-take-back-gets-a-goal.md)
- [The take-back's D1 batch gets a slow test now](decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now.md)
- [The brief matches, and the goal take-back-agreement is seeded](decisions/2026-12-10-the-brief-matches-and-the-goal-take-back-agreement-is-seeded.md)
- [take-back-agreement waits behind workflow-table](decisions/2026-12-10-take-back-agreement-waits-behind-workflow-table.md) (superseded)
- [take-back-agreement begins after workflow-table closed](decisions/2026-12-10-take-back-agreement-begins-after-workflow-table-closed.md)

Two decisions of the [architecture log](../ideal-architecture/README.md) bound this packet: new goals enter
[one in, one out](../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md), and
its research [starts now on three lanes](../ideal-architecture/decisions/2026-12-08-the-two-packets-research-starts-now-on-three-lanes.md).

## Trail

- 2026-12-08 — Opened from Benjamin's answers by dialog. Three decisions recorded. Research lanes started.
- 2026-12-09 — The first reading said rung 4 held nothing. That was wrong: Verify proves the model's own rules with
  a solver. The table says so now, and the first trial's question was put to Benjamin with that in front of him.
- 2026-12-09 — The first report: the census of every rung, from three research lanes, with 95 of 307 claims read
  by sceptics. Benjamin answered its six questions by dialog; six decisions recorded.
- 2026-12-09 — Trial 1 run: a Quint model of the writer and the walk, checked with TLC and replayed on the real
  sagas, caught a planted break in each and passed the code as it is
  ([report 02](research/02-trial-1-a-quint-model-replayed-on-the-writer.md)).
- 2026-12-09 — The same two breaks passed every job of hosted CI, the catalog's tests and Verify's search
  included (two draft pull requests, read and closed). Benjamin chose two plain tests for the waits and no goal
  for the replay.
- 2026-12-09 — Trial 2 run: Bombadil v0.8.1 caught a planted `Ready` count break on the review screen (178 s, 418
  states) and passed the restored app (6 min, 948 states), with `*.bombadil.ts` exempted from Effect source laws by
  file pattern ([report 03](research/03-trial-2-bombadil-on-the-imports-screens.md)). Shrinking was unreadable and no
  real defects were found; not worth a goal yet.
- 2026-12-09 — Trial 3 run: `.agents/skills/verify-import` and the new `import-sample` journey caught a planted
  Result-count break in 48 s and passed the restored app in 38 s
  ([report 04](research/04-trial-3-a-generated-verify-skill.md)). Worth keeping now; no separate goal needed.
- 2026-12-10 — The round after the three trials, answered by Benjamin by dialog as recommended: a fourth trial
  stops a take-back midway and writes the take-back journey, the verify skill is named in `CLAUDE.md`'s "Look at
  it", trial 1's replay experiment is dropped and the Bombadil spec stays, run on demand. Four decisions recorded.
- 2026-12-10 — Trial 4 run: D1's one batch stayed whole however the take-back was stopped, and a second press
  finished it; a planted split of that batch was caught leaving half, and the code as it is passed. A request hung up
  mid-walk leaves the model taken back and D1 imported with nothing said
  ([report 05](research/05-trial-4-a-take-back-stopped-midway.md)). The `take-back` journey was added.
- 2026-12-10 — Benjamin chose a goal for the hang-up and a slow test of D1's batch now (two decisions). The
  [brief](BRIEF.md) written, and confirmed by Benjamin to match: the packet graduates to the goal
  [take-back-agreement](../../goals/take-back-agreement/SPEC.md), seeded, not begun.
- 2026-12-10 — The orchestrator, deciding for Benjamin while he is away, held take-back-agreement behind
  workflow-table: 28 goals are active against a cap of 26
  ([decision](decisions/2026-12-10-take-back-agreement-waits-behind-workflow-table.md)).
- 2026-12-10 — workflow-table closed and 26 goals were active: the orchestrator began take-back-agreement
  ([decision](decisions/2026-12-10-take-back-agreement-begins-after-workflow-table-closed.md)). Its step 1 put an
  import into the split on three fresh stacks and recorded what five actions do
  ([history](../../goals/take-back-agreement/history/2026-12-10-an-import-in-the-split.md)).
