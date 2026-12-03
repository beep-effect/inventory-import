---
type: Exploration
title: Traits
description: Whether Traits (reusable agent preferences stored as Markdown and checked by a decision model through MCP) is set up here, and how it sits beside the laws, the standards and the effect-first, schema-first and crispen skills.
status: graduated
stage: graduated
next: nothing; the goal `traits` is closed, and a follow-up is chosen once the five traits have been used
---

# Traits

Benjamin's request is in [CAPTURE.md](CAPTURE.md). What Traits is, read from its source at `76bb715` (traits 0.5.17),
and how it meets this repository is [research/01-traits-survey.md](research/01-traits-survey.md). The trial is
[research/02-traits-trial.md](research/02-traits-trial.md), and why it missed its bar is
[research/03-why-the-trial-missed.md](research/03-why-the-trial-missed.md). The five traits as approved are
[research/04-the-five-traits.md](research/04-the-five-traits.md), and the plan is [BRIEF.md](BRIEF.md). Decisions are one
file each in `decisions/`.

## Open questions

None. The brief is signed (`decisions/2026-12-03-the-traits-brief-matches.md`) and the packet graduated to the goal
[`traits`](../../goals/traits/SPEC.md), which came from the brief. Deferred, each with its reason in the brief's last
section: a larger corpus with Benjamin reading a sample, and `derive_trait`
as an overlap test.

## Trail

- 2026-12-03: captured; traits 0.5.17 read from its clone; the survey written.
- 2026-12-03: ten decisions answered in three rounds: judgement rules only, a trial before any setup, crispen's
  ladder first, the existing OpenRouter key, the six traits' wording, the pass bar and the appetite.
- 2026-12-03: the trial run twice on 24 files: 9 of 12 known violations found, 28 % and 25 % of findings wrong, the
  runs agreeing on 66 % of chunks; about one cent and 1.5 s a run. The bar is not met; four of the six traits did
  well and rung 2 failed.
- 2026-12-03: Benjamin asked why and whether it is ours to control. It is: the default model answers differently on
  each call; seven others are the same on every call, and with Perplexity's or Liquid's the six traits meet the bar
  (6 % and 11 % of findings wrong). Rung 2 needs worked examples, not a list of names.
- 2026-12-03: twelve more decisions in three rounds: `perplexity/pplx-decider-v1.2`, rung 2 not a trait, rungs 1
  and 5 reworded (30 of 32 findings true), the trait file as the rule with one standard, traits saved by dialog,
  checks advisory before a commit, both agents, the existing key, setup only. The brief written.
- 2026-12-03: Benjamin: "The brief matches." Graduated to the goal `traits`; the trial worktree removed.
- 2026-12-03: three decisions while the goal was built: `traits.ts` a fallow support entry, the server started
  without its launcher (the deferred install question, answered), and `excludes`, which Traits 0.5.17 does not
  apply, said in the standard and shipped.
- 2026-12-03: the setup merged (#802). Three more decisions: the goal closed in a Markdown pull request, Benjamin
  sends the `excludes` report upstream, and the five traits are used before any follow-up is shaped.

## Goals

List this packet’s goals and their status with `bun run beep docs links explorations/traits`, or find their specifications with `rg -lUP '\A\x{FEFF}?---\h*\R(?:(?!^---\h*\r?$).*\n)*?^[\x22\x27]?from[\x22\x27]?\h*:\h*[\x22\x27]?explorations/traits[\x22\x27]?\h*(?:#[^\r\n]*)?\r?$' goals/*/SPEC.md`.
