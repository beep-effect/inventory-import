---
type: Plan
title: Endpoint services, plan
description: The order of the endpoint-services work, each step's owner and where it stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and the acceptance. Status is one of `todo`, `doing`, `done`.

## Order

| # | Step | Owner | Status |
| --- | --- | --- | --- |
| 0 | Round eight answered and recorded; SH-1 amended; this packet | Benjamin, agent | done |
| 1 | Access: the identity, people and activity groups name their endpoints | agent | done |
| 2 | Catalog: the items, imports and assistant groups name their endpoints; the assistant's handler becomes `answerView`, so the group's `view` is shorthand | agent | done |
| 3 | App: `systemEndpoints`, handed to `handleAll` as the others are | agent | done |
| 4 | Helpers name their members: the three `ImportStoreMemory` helpers (their actor-first inner helpers renamed `…By`, `…In`), `offService`, and the `InfraSetup` and `Mutants` stand-ins | agent | done |
| 5 | `service-shape:check` reads member-building helpers and endpoint groups, with tests | agent | done |
| 6 | `bun run check`, seen on screen, the pull request | agent | done |

Not a step, and Benjamin's: merging the pull request.

## Closing note

Every endpoint group and member-building helper names its members, and `service-shape:check` holds it with no
ledger and no new exception. The acceptance in SPEC.md says what was checked and seen.

## Current blocker

None.

## Choices made along the way

- Round eight's services were built and failed `lazyEffect` and `leakingRequirements` in `bun run check`; Benjamin
  chose round nine, and the services were taken out again before any commit.
- A helper's return type ending in `Shape` that its file declares as a `type` alias (`ItemFacetsShape`, a data type)
  is not read: SH-1 shapes are interfaces.
