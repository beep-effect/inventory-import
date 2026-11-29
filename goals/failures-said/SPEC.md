---
type: Goal
title: "failures-said"
description: A failure says what it is, to the person in words and to whoever debugs it in a record, through Effect's Cause, Exit, S.Defect and ErrorReporter, with the standard, the laws and the skill reference that keep it so.
status: active
from: explorations/observability
---

# `failures-said`

Graduated from [the observability exploration](../../explorations/observability/README.md) on 2026-11-29. The plan
is its [brief](../../explorations/observability/BRIEF.md); the research is
[01](../../explorations/observability/research/01-error-primitives.md) (the primitives) and
[03](../../explorations/observability/research/03-repo-errors-audit.md) (the audit).

## Objective

No failure is lost or misread. The person reads words that fit what happened, and nothing for an interrupt. Every
defect, wherever it happens, leaves a record with a trace id. A routine refusal is one line. The next change cannot
bring the old shapes back, because a law refuses them.

## Non-goals

Span attributes, metrics, export and teardown, which are `rich-telemetry`'s. The brief's No-gos. New words for any
failure that has words today, beyond the defect sentence and `FileNotKept`.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Each step lands its rule in `docs/standards/errors.md`, its law, and its lines of
  `.claude/skills/effect-first-development/references/observability-here.md` in the same pull request. The copied
  `SKILL.md` gains only an "In this repository" section.
- Every Effect API is checked against the installed source before it is written (research 01 names the lines).
- A change to what the person sees is looked at in the headless browser, from a real import.
- The words of the Activity entry (step 6) and of the `FileNotKept` line (step 2) are Benjamin's: asked by dialog
  before they are built.

## Acceptance

In [the plan](PLAN.md).

## Decisions

All in [the packet's decisions](../../explorations/observability/decisions/), one file each. A step that meets a new
question writes it there.
