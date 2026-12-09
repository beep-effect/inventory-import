---
type: Exploration
title: Verification ladder
description: Which of the techniques that turn agent judgment into deterministic checks this repository holds, which it lacks, and which gap is worth a goal, from a census of seven rungs and three scratch trials.
status: active
stage: research
next: The census of every rung against the repository and Benjamin's testing list, from three research lanes checked by sceptics; then the three trials.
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

A first reading, from the goals and a search of the code. The census replaces it.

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
   presses at once, a stop midway, a retry), in TLA+ or Quint as the census picks
   ([decision](decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md)). It models nothing Verify
   already proves.
2. Bombadil, a property-based tester of web screens, on the import's screens.
3. A generated verify skill: a scripted way to start the app, drive one feature as a person does and keep the
   evidence.

A trial is done when it has been seen to fail on a broken variant of the code it guards.

## Decisions

`bun run beep decisions list explorations/verification-ladder` prints them.

- [One packet and three trials](decisions/2026-12-08-one-packet-and-three-trials.md)
- [Stray Markdown is refused by a folder rule](decisions/2026-12-08-stray-markdown-is-refused-by-a-folder-rule.md)
- [Rule evals are designed here and built in agent-loop](decisions/2026-12-08-rule-evals-are-designed-here-and-built-in-agent-loop.md)
- [Trial 1 models only what Verify leaves out](decisions/2026-12-09-trial-1-models-only-what-verify-leaves-out.md)

Two decisions of the [architecture log](../ideal-architecture/README.md) bound this packet: new goals enter
[one in, one out](../ideal-architecture/decisions/2026-12-08-packets-open-now-and-goals-go-one-in-one-out.md), and
its research [starts now on three lanes](../ideal-architecture/decisions/2026-12-08-the-two-packets-research-starts-now-on-three-lanes.md).

## Trail

- 2026-12-08 — Opened from Benjamin's answers by dialog. Three decisions recorded. Research lanes started.
- 2026-12-09 — The first reading said rung 4 held nothing. That was wrong: Verify proves the model's own rules with
  a solver. The table says so now, and the first trial's question was put to Benjamin with that in front of him.
