---
type: Goal
title: "rich-telemetry"
description: Spans, log lines and metrics that carry ids, counts and outcomes from one vocabulary, exported from both Workers and torn down on every exit, with the standard, the laws and the skill reference that keep it so.
status: active
from: explorations/observability
---

# `rich-telemetry`

Graduated from [the observability exploration](../../explorations/observability/README.md) on 2026-11-29. The plan
is its [brief](../../explorations/observability/BRIEF.md); the research is
[02](../../explorations/observability/research/02-logging-otel-primitives.md) (the primitives),
[04](../../explorations/observability/research/04-repo-logging-telemetry-teardown-audit.md) (the audit) and
[05](../../explorations/observability/research/05-rich-spans.md) (rich spans).

## Objective

Whoever debugs or operates the app can answer, from a trace, a log line or a chart: which organization and import,
how many rows by outcome, how large, which model at what cost, and whether it ended ok, refused, as a defect or
interrupted. Nothing the person typed or loaded is in any of it. It is built after `failures-said`.

## Non-goals

The collector's vendor, sampling and retention (deferred to Benjamin). One span name form. The brief's No-gos.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Schema first: the key registry and the metric label subset are designed and reviewed before a helper uses them.
- Each step lands its rule in `docs/standards/config-and-logs.md`, its law, and its lines of the skill reference in
  the same pull request.
- Every Effect API is checked against the installed source; `effect/observability` and `effect/devtools` are marked
  unstable, so each use is covered by a test.
- An attribute key comes from the registry; a metric label comes from its subset; neither holds row content, search
  text, a secret or, for a metric, an id.
- Export is off until a collector URL is set, which is Benjamin's step.

## Acceptance

In [the plan](PLAN.md).

## Decisions

All in [the packet's decisions](../../explorations/observability/decisions/), one file each. A step that meets a new
question writes it there.
