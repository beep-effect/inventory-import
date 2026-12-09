---
type: Plan
title: "app-mapping-tools, plan"
description: The steps of the app-mapping-tools goal in seven pull requests and a closing one, their status, and what each waits on.
---

# Plan

[SPEC](SPEC.md) holds the objective, the constraints and acceptance; the
[brief](../../explorations/app-mapping-tools/BRIEF.md) holds the sketch, step by step. Status is `todo`, `doing`,
`done` or `dropped`.

Steps 1 to 9, 11, 15 and 18 to 21 have landed, and with them pull request 1b's and pull request 4's acceptance. On December 5 Benjamin
authorized the browser and local server work required by this goal. Routine validation runs on hosted CI.

| # | Step | PR | Waits on | Status |
| --- | --- | --- | --- | --- |
| 1 | The redactor moves from `@beep/agent-record` to a foundation package made by `create-package`; agent-record imports it | 1a | nothing | done [proof](history/2026-12-05-system-browser.md) |
| 2 | `@beep/app-map` made by `create-package --family tooling`, its own CLI, the `map` group forwarded by `beep`; schemas `Target`, capture manifest, record list | 1a | 1 | done [proof](history/2026-12-05-system-browser.md) |
| 3 | The guard as a pure function, with the hostile corpus | 1a | 2 | done [proof](history/2026-12-05-system-browser.md) |
| 4 | `map scrub` and its by-value check | 1a | 1, 2 | done [proof](history/2026-12-05-system-browser.md) |
| 5 | The Chrome lookup moves to a foundation package; playwright-core moves to the root catalog | 1b | the compute limit | done [proof](history/2026-12-05-system-browser.md) |
| 6 | `map capture`: the guarded browser, its watchdog and lock, refusals, the record list written before and after each write | 1b | 3, 5 | done [own-app capture](history/2026-12-05-own-app-capture.md), [session lifetime](history/2026-12-05-session-lifetime.md) |
| 7 | The capture itself: HAR and streams, recording only after sign-in | 1b | 6 | done [own-app capture](history/2026-12-05-own-app-capture.md#the-passing-run) |
| 8 | `map cleanup` | 1b | 6 | done [own-app cleanup](history/2026-12-05-cleanup-inspection.md#own-app-cleanup-command) |
| 9 | Trial 4: the streaming fixture | 1b | 7 | done [trial 4](history/trial-4-streams.md#result) |
| 10 | Trial 1: the driver | 2 | PR 1b merged | doing [trial 1](history/trial-1-driver.md#result): the Claude Code runs are done; the Codex runs wait on its usage limit |
| 11 | Trial 2: the MCP servers under bunx | 2 | PR 1b merged | done [trial 2](history/trial-2-bunx.md) |
| 12 | Trial 6: who asks for a source map, Firecrawl against a preview deploy among them | 2 | 10, 11 | todo |
| 13 | The `explorer` skill and `map routes` | 2 | 10 | todo |
| 14 | Firecrawl's MCP server pinned; the skill's public-site section | 2 | 12 | todo |
| 15 | Playwright MCP 0.0.86 in its four places | 2 | 11 | done [trial 2](history/trial-2-bunx.md) |
| 16 | `map components`; trial 5 | 3 | PR 2 merged | todo |
| 17 | Clips; design tokens | 3 | 12, 16 | todo |
| 18 | The record fixture, as GraphQL and as REST | 4 | PR 1b merged | done [#1338](https://github.com/beep-effect/inventory-import/pull/1338), [hosted](https://github.com/beep-effect/inventory-import/actions/runs/47546626740) |
| 19 | `map introspect` | 4 | 18 | done [#1338](https://github.com/beep-effect/inventory-import/pull/1338), [hosted](https://github.com/beep-effect/inventory-import/actions/runs/47546626740) |
| 20 | `map operations` | 4 | 19 | done [#1338](https://github.com/beep-effect/inventory-import/pull/1338), [hosted](https://github.com/beep-effect/inventory-import/actions/runs/47546626740) |
| 21 | `map shapes` and the printer to Effect v4 Schema | 4 | 18 | done |
| 22 | `map stack` and the `stack-evidence` skill | 5 | PR 1b merged | done [#1340](https://github.com/beep-effect/inventory-import/pull/1340) `2f6e88d` |
| 23 | `map test` and `map record`; the planner, generator and healer ported into skills | 5 | PR 2 merged | doing [own-app trial](history/2026-12-05-map-test.md) |
| 24 | Trial 7: the attack on the guard | 5 | 18, 23 | doing [trial record](history/2026-12-05-trial-7.md), [review decision](history/2026-12-05-trial-7-review.md); browser-wide guard `c71fab10`; capture on it and the #1341 cases `5a8b5913`; empty listed values, NDJSON call rules and ignored sockets by Benjamin's answers; guard-first, read sockets and the address in the stop count after the third review; the fifth review's three gaps closed (offline-only install, the sign-in browser sends reads and sign-in only, startup page sockets refused); the seventh review's gap closed (a headed launch opens only on a display an Xvfb or Xvnc started for it serves, never :0, :1 or the session's own); its test run on tbk-worker (fast suite passes; the type-check of its files clean, 175 older errors remain; slow tests need a Chrome tbk-worker lacks); awaiting independent review |
| 25 | Trial 8: the store's layout | 6 | 13, 16, 20, 21 | todo |
| 26 | `map validate`, the `map-keeper` skill, the commands' rows in the docs | 6 | 25 | todo |
| 27 | Close the goal: the SPEC's status, the Acceptance boxes, a closing note | closing | PR 6 merged | todo |

Benjamin's: starting the goal; lifting the compute limit, or excepting this goal from it, before step 5; and, if a
trial's attack gets past the guard and cannot be closed in the browser, whether the guard becomes a local proxy
(the brief's "What a route handler cannot close").

Each trial leaves a record in `history/` named for it, which the SPEC's Acceptance cites.
