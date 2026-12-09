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
| 6 | `map capture`: the guarded browser, its watchdog and lock, refusals, the record list written before and after each write | 1b | 3, 5 | done [proofs](history/2026-12-08-status-notes.md#step-6) |
| 7 | The capture itself: HAR and streams, recording only after sign-in | 1b | 6 | done [own-app capture](history/2026-12-05-own-app-capture.md#the-passing-run) |
| 8 | `map cleanup` | 1b | 6 | done [own-app cleanup](history/2026-12-05-cleanup-inspection.md#own-app-cleanup-command) |
| 9 | Trial 4: the streaming fixture | 1b | 7 | done [trial 4](history/trial-4-streams.md#result) |
| 10 | Trial 1: the driver | 2 | PR 1b merged | done [trial 1](history/trial-1-driver.md#result) |
| 11 | Trial 2: the MCP servers under bunx | 2 | PR 1b merged | done [trial 2](history/trial-2-bunx.md) |
| 12 | Trial 6: who asks for a source map, Firecrawl against a preview deploy among them | 2 | 10, 11 | done [trial 6](history/trial-6-source-maps.md#result) |
| 13 | The `explorer` skill and `map routes` | 2 | 10 | done [map validate](history/2026-12-05-explorer-walk.md#map-validate-on-the-graph) |
| 14 | Firecrawl's MCP server pinned; the skill's public-site section | 2 | 12 | done [pinned](history/2026-12-08-firecrawl-pinned.md#step-14) |
| 15 | Playwright MCP 0.0.86 in its four places | 2 | 11 | done [trial 2](history/trial-2-bunx.md) |
| 16 | `map components`; trial 5 | 3 | PR 2 merged | done [trial 5](history/trial-5-fibers.md#result) |
| 17 | Clips; design tokens | 3 | 12, 16 | done [clips](history/trial-5-fibers.md#clips) |
| 18 | The record fixture, as GraphQL and as REST | 4 | PR 1b merged | done [#1338](history/2026-12-08-status-notes.md#steps-18-to-20) |
| 19 | `map introspect` | 4 | 18 | done [#1338](history/2026-12-08-status-notes.md#steps-18-to-20) |
| 20 | `map operations` | 4 | 19 | done [#1338](history/2026-12-08-status-notes.md#steps-18-to-20) |
| 21 | `map shapes` and the printer to Effect v4 Schema | 4 | 18 | done |
| 22 | `map stack` and the `stack-evidence` skill | 5 | PR 1b merged | done [own-app run](history/2026-12-08-own-app-stack.md#result) |
| 23 | `map test` and `map record`; the planner, generator and healer ported into skills | 5 | PR 2 merged | done [trial 7](history/2026-12-09-trial-7-green.md) |
| 24 | Trial 7: the attack on the guard | 5 | 18, 23 | done [trial 7](history/2026-12-09-trial-7-green.md) |
| 25 | Trial 8: the store's layout | 6 | 13, 16, 20, 21 | done [trial 8](history/trial-8-store-layout.md#result) |
| 26 | `map validate`, the `map-keeper` skill, the commands' rows in the docs | 6 | 25 | done [Validate.test.ts](https://github.com/beep-effect/inventory-import/actions/runs/48302576693) |
| 27 | Close the goal: the SPEC's status, the Acceptance boxes, a closing note | closing | PR 6 merged | done [closing note](#closing-note) |

Benjamin's: starting the goal; lifting the compute limit, or excepting this goal from it, before step 5; and, if a
trial's attack gets past the guard and cannot be closed in the browser, whether the guard becomes a local proxy
(the brief's "What a route handler cannot close").

Each trial leaves a record in `history/` named for it, which the SPEC's Acceptance cites.

## Closing note

**What stands.** `@beep/app-map` and its `bun run beep map` commands: `capture` behind one guarded browser (a pace,
a host list, no source map, no write but a tagged record on its own list, refusals counted and the session stopped
on a repeat), `state` and `routes` with the `explorer` skill, `components` and `clip` with design tokens, `introspect`,
`operations` and `shapes` (Effect v4 Schemas from captured bodies), `stack` with the `stack-evidence` skill, `test` and
`record` with the planner, generator and healer skills behind the guarded Playwright `test` (`@beep/app-map/playwright`),
and `validate` and `query` with the `map-keeper` skill over a DuckDB store that refuses raw captures and secrets. The
eight trials each left a record in `history/`, and every Acceptance box cites one, a hosted run or both.

**What was learned.**

1. The Playwright CLI is the driver: it took fewer tool calls than the MCP route in trial 1, and the guard belongs on
   the browser Playwright hands out, not on the agent's tools.
2. A route handler can hold the guard (trial 7's attacks, 37 hosted tests, refused before any reached a server) once
   the browser starts offline, is sealed until the guard holds it, and refuses a debug or inspector mode at launch.
3. Production React builds give no readable component names (trial 5): components are known by their rules and
   their pictures, not by fibers.
4. Compute decides where a run can go: the last components run needed a hidden display on a machine with a browser
   and spare load, which took two delegated decisions to place.

**What is left, as follow-ups outside this goal.**

1. A request that answers after capture's 15 s wait stops the session (seen once on a 17 s confirm in step 16).
2. `map query` can read tables from two rebuilds, and the component report is written inside the capture session's
   finish step (CodeRabbit's review of #1417; each needs a design of its own).
3. `map components` walks routes only, so a sheet or dialog with no address is reported missed (the review's
   "Why flagged?" sheet in step 16).
4. The first walk of a real target runs from its own private repository, with its owner signed in, under the guard
   this goal built.
