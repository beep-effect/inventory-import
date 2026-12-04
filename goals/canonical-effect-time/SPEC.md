---
type: Goal
title: Canonical Effect time
description: Decode instants and elapsed durations at system boundaries and use Effect values through application logic.
status: done
from: explorations/ideal-architecture
---

# Canonical Effect time

## Objective

An instant enters application and business logic as `DateTime.Utc`. An elapsed interval enters as `Duration.Duration`.
The adapter owns the external representation and its units. Audit all repository-owned surfaces, including tooling,
tests, models and generated contracts. Identify external and vendored obligations explicitly.

## Scope

The audit covers repository-owned TypeScript, SQL and workflow adapters, model proofs, tests, browser components,
tooling, and the dependency interfaces they call.

## Non-goals

Deployments, live database migrations and changes to the upstream Effect checkout are outside this source change.

## Constraints

Use the dedicated worktree. Preserve historical storage units, supported identities, ambiguous input and calendar
meaning. Public kernel inputs follow the explicit-zone decision. Browser calendar controls and external tools keep
the representations their protocols require.

## Acceptance

- [x] Inventory the declarations in the four requested source locations. The [API inventory](API.md) records each source line and checks each name against the installed Effect dependency.
- [x] Trace units, producers, consumers and verification paths through the [usage](USAGE-ACCESS-AUDIT.md), [catalog](CATALOG-AUDIT.md) and [platform](PLATFORM-AUDIT.md) audit reports. Repeat the census on the resulting application and tooling sources.
- [x] Verify ID constraints, signed historical epoch-day replay and model invariants. Run the usage package's `test`, `prove` and `verify`, and the local Durable Object stack test.
- [x] Verify boundary round trips, invalid input, precision, time zones and clocks through the package tests listed in each audit, including the kernel's instant property tests in two process time zones.
- [x] Exercise `beep hook idioms` and `beep schema-idioms hint` through their CLI tests. Run the approved trait against historical and current files and record its [calibration](TRAIT-CALIBRATION.md).
- [x] Run `bun run check`, `bun run check:changed` and `bun run beep docs check` and record their results and any limitations in the [plan](PLAN.md).

## Decisions

- [Repository-owned guidance and codecs](../../explorations/ideal-architecture/decisions/2026-12-04-temporal-codecs-belong-in-inventory-import.md).
- [Resolved civil dates use UTC midnight](../../explorations/ideal-architecture/decisions/2026-12-04-resolved-civil-dates-are-utc-days.md).
- [Allowance events keep epoch days](../../explorations/ideal-architecture/decisions/2026-12-04-allowance-events-keep-epoch-days.md).
- [Temporal trait wording](../../explorations/traits/decisions/2026-12-04-temporal-values-stay-canonical.md).
- [Usage uses kernel IDs](../../explorations/ideal-architecture/decisions/2026-12-04-usage-uses-kernel-ids.md).
- [AI elapsed time encodes as truncated whole milliseconds](../../explorations/ideal-architecture/decisions/2026-12-04-ai-elapsed-time-encodes-whole-millis.md).
- [Implementation scope confirmed](../../explorations/ideal-architecture/decisions/2026-12-04-canonical-effect-time-scope-confirmed.md).
- [Public instants require an explicit zone](../../explorations/ideal-architecture/decisions/2026-12-04-instant-needs-an-explicit-zone.md).
