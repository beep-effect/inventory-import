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
| 1 | Access: `IdentityEndpoints`, `PeopleEndpoints`, `ActivityEndpoints`, `ActivityCounter` | agent | todo |
| 2 | Catalog: `ItemsEndpoints`, `ImportsEndpoints`, `AssistantEndpoints`, and the tests that yield them | agent | todo |
| 3 | App: `SystemEndpoints`; `App.handlers.ts` and `App.layer.ts` yield and provide the services | agent | todo |
| 4 | The three `ImportStoreMemory` helpers name their members | agent | todo |
| 5 | `service-shape:check` reads member-building helpers, with a test | agent | todo |
| 6 | `bun run check`, seen on screen, the pull request | agent | todo |

Not a step, and Benjamin's: merging the pull request.

## Current blocker

None.
