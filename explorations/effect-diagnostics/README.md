---
type: Exploration
title: Effect diagnostics
description: Which of seven Effect patterns can a checker prove, and where should each finding reach its author?
status: graduated
stage: graduated
next: Choose a separate goal before implementing another candidate.
---

# Effect diagnostics

An import can report success while its state update never ran. A predicate can claim a valid item after inspecting just one field. How should this repository catch those mistakes without rejecting valid adapters or deliberate domain choices?

The [seven candidates](research/01-diagnostic-gaps.md) come from a comparison with lintEffect. The [confirmed brief](BRIEF.md) separates proven mistakes from questions for review.

## Decisions

[Run repository checks and adopt upstream coverage when equivalent.](decisions/2026-12-15-typed-checks.md)

[One rule end to end](decisions/2026-12-15-first-delivery.md)

[Direct discard of any Effect returned by sync](decisions/2026-12-15-direct-discard.md)

[Review and clear before enforcement](decisions/2026-12-15-clean-before-enforcement.md)

[Opt-in reports for both](decisions/2026-12-15-opt-in-reports.md)

[The brief matches. Graduate and seed the first goal](decisions/2026-12-15-confirm-brief.md)

## Goals

The [first goal](../../goals/discarded-nested-effect/SPEC.md) shipped one cached law in [PR #1963](https://github.com/beep-effect/inventory-import/pull/1963). List linked goals with `bun run beep docs links explorations/effect-diagnostics` or search with `rg "from: explorations/effect-diagnostics" goals`.

[Enable one cached law](decisions/2026-12-15-enforce-discarded-nested-effect.md)

## Trail

- 2026-12-15 — Opened the packet on c01b7dd9c9 and carried forward the compiler and AtomRegistry experiment from 916e243f80.
- 2026-12-15 — Benjamin chose repository checks with upstream adoption.
- 2026-12-15 — Ship the discarded Effect check end to end and measure the shared checker before adding the other six.
- 2026-12-15 — Check immediate asVoid and as after Effect.sync in pipe and data-first forms for any proven Effect return. Leave stored and flattened results alone.
- 2026-12-15 — Review and clear every existing finding before enforcing the first rule. Resolve behavior changes explicitly.
- 2026-12-15 — Implement both detectors as opt-in reports with examples and counterexamples. Findings never fail CI.
- 2026-12-15 — The brief matches. Graduate and seed the first goal. Preserve the seven-check roadmap and prepare discarded-nested-effect for a separate launch.
- 2026-12-15 — Launched the first goal. Benjamin approved one cached law after the clean audit.
