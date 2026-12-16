---
type: Research
title: What the migration proved and what can regress
description: Source audit of the installed ui-sdk testing helpers, agent bridge, and upstream browser techniques against the kit and inventory app.
---

# What the migration proved and what can regress

The strongest lead is a test we already know caught mistakes. The [migration QA record](../../../docs/qa/QA.md#2026-12-09-ui-sdk-migration-browser-walk-and-agent-test-commit-5ccce7706f-branch-ui-sdk-migrationintegration)
reports three unnamed entries on the first pass. After repairs, seven screens had no unnamed visible entries
and each passed one action. Four actions changed the theme. A broken Match picker could still pass that test.

## Evidence and limits

Audited inventory-import at `ea273f8cbe` on 2026-12-15. A search of tracked code for `uiSdkAgent`,
`@ui-sdk/{core,react}/{testing,agent,observe,history}`, `checkPattern`, `checkDirection`, `checkServer`
and `__UI_SDK_STRICT__` found the [bridge](../../../apps/inventory/src/web/Shell/AgentBridge.browser.ts)
but no repeatable consumer of the bridge or these testing helpers. This search cannot exclude external QA
or equivalent assertions made without the SDK. No browser or fault injection trial has run for this report.

The [catalog](../../../package.json) pins React and core to 0.1.0-beta.24. Read the installed React
`docs/{llms.txt,agents.md,core.md}`, core's `skills/ui-sdk/references/testing.md`, and the
[public index](https://ui-sdk.dev/llms.txt). In `~/YeeBois/references/ui-inspiration/ui-sdk`, revision
`c0159a7b` declares beta.24. The checkout at `21c25165` declares beta.25. Comparing those revisions
shows changes in `packages/core/src/page/agent/{agent,guard}.ts` around inspecting closed sections.
The testing directory has no diff. Verify behavior on the installed release before relying on it.

## What to try and how to tell if it helps

| Capability | Concrete failure to look for | Limit or comparison |
| --- | --- | --- |
| Bridge snapshot, query and act | Remove a meaningful control's name in a fixture. Require the expected control by name, then set an Items search and check the visible result count against fixture data. | Counting unnamed entries alone misses a control that disappears entirely. A successful action alone says nothing about the results. |
| Agent subscription and Observe | Trace a cancelled step change and compare the selected step with the panel a person sees. | Observe can include changes hidden from the agent. Use synthetic fixtures and retain only the relevant event fields. History is experimental and cannot roll back an import. |
| Strict development warnings | Mount a deliberately misconfigured part under `__UI_SDK_STRICT__` and verify that the expected warning fails the test. | First confirm development warnings are enabled in the test build. The flag cannot diagnose arbitrary styling errors. |
| Primitive mount, input, focus, announcements and settle | Move a [sortable](../../../packages/foundation/ui-system/ui/src/components/sortable.tsx) item by keyboard, cancel and check order, focus and announcement. | Use the primitive for state and a browser for drag geometry. Simulated announcements alone cannot tell us what a real screen reader says. |
| Pattern checks | On an original widget matching a supported pattern, break a relationship between parts and require a specific diagnostic. | Core's `src/testing/check-pattern.ts` supports 15 patterns. Neither grid nor reorder is one. No suitable custom widget established yet. |
| Direction, server rendering and part reads | Check a custom primitive's arrow navigation in both directions or expose a browser dependency during server rendering. | Choose only where the primitive promises that behavior. Part attributes cannot prove placement or contrast. |

The [migration survey](../../ui-sdk-migration/research/02-ui-sdk-api-and-component-map.md#4-testing-aids-ui-sdk-ships)
suggested pattern checks on the stepper and action bar. The shipped [stepper](../../../packages/foundation/ui-system/ui/src/components/stepper.tsx)
uses SDK Tabs and the [action bar](../../../packages/foundation/ui-system/ui/src/components/action-bar.tsx)
uses Toolbar. The installed testing guide says to test our wiring on supplied components. For example,
refuse a step through `onValidate` and check selection, panel and focus together. Repeating the library's
Tabs suite would miss this application rule.

## What the upstream team does in a browser

The reference checkout's `tests/README.md` describes techniques separate from the public testing exports.
Its accessibility specs run axe in multiple states and compare ARIA trees. Its virtual screen reader compares
phrases. Its performance specs count renders, subscriptions and DOM writes per interaction. A useful experiment
would open a dialog and inspect its name, focus return and spoken output before and after a deliberate defect.
A second defect that clips the footer at 390 px could leave all those checks green. Keep the
[screen review](../../../docs/reviewing/screen-review.md) for layout, legibility and visual hierarchy.

The [existing decision](../../ui-sdk-migration/decisions/2026-12-09-the-agent-test-runs-on-a-bridge-loaded-only-on-agent.md)
keeps the bridge behind `?agent` and refuses marked actions. A refusal test should use a synthetic callback
and verify zero invocations. Querying closed sections can itself open UI and run callbacks. WebMCP registration
is separate from local bridge tests and unnecessary for those checks.
