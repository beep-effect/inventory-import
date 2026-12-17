---
type: Exploration
title: Finding behavioral counterexamples
description: How an agent can discover a missing rule and find a short sequence of calls that breaks it, starting with workflow.
status: graduated
stage: graduated
next: Follow the workflow-counterexamples trial.
---

# Finding behavioral counterexamples

[Benjamin asked](CAPTURE.md) how to find the next workflow race. Both runners could agree
on the wrong result. What else can an agent observe that would give the mistake away?

[Two workflow histories](research/01-two-workflow-histories.md) compares replies, stored steps and what reached a recipient.

[What the checks can miss](research/02-what-the-checks-can-miss.md) outlines a search an agent could try.

## Where the work stands

Benjamin approved the [brief](BRIEF.md). The [goal](../../goals/workflow-counterexamples/SPEC.md)
[started on 2026-12-16](../../goals/workflow-counterexamples/history/2026-12-16-launch.md). Real actions and any
shared tooling wait for domain requirements and evidence from the trial.

Run `bun run beep docs links explorations/behavioral-counterexamples` or search with
`rg "^from: explorations/behavioral-counterexamples$" goals/*/SPEC.md`.

## Trail

- 2026-12-16. [Start with workflow and look for missing rules](decisions/2026-12-16-workflow-first.md).
- 2026-12-16. [Keep disputed examples for a decision](decisions/2026-12-16-missing-rules.md).
- 2026-12-16. [A final approval rules out a final denial in the pilot](decisions/2026-12-16-final-messages.md).
- 2026-12-16. [Test discovery with a hidden change and a valid control](decisions/2026-12-16-test-discovery.md).
- 2026-12-16. [Run one workflow experiment on demand](decisions/2026-12-16-one-experiment.md).
- 2026-12-16. [Graduate the exploration and hold the goal](decisions/2026-12-16-workflow-counterexamples-brief-matches.md).
- 2026-12-16. [A read returns the last committed snapshot](decisions/2026-12-16-workflow-pilot-reads.md).
