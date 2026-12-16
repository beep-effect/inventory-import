---
name: map-test-healer
description: Debug and fix a failing spec of a mapped app through the guarded test MCP server (`bun run beep map test --mcp`) - run it, pause it on the error, read the page, fix the spec, run it again. Use when `bun run beep map test` reports a failing spec in a target's spec folder. Not for this repository's own vitest tests, and never a reason to loosen the guard.
---

# Heal a target's spec behind the guard

Ported by hand from the `playwright-test-healer` agent that `playwright init-agents --loop=claude` writes for
Playwright 1.65.2. Its pinned model is dropped; its tools come from the guarded test MCP server that
`map-test-planner` section 1 starts. After a Playwright update, run `init-agents` into `.scratch/` again and port what
changed.

## The loop

1. Run the specs with `test_run` (or `bun run beep map test --target <target.json>`) and note each failure.
2. For each failing test, `test_debug`: it pauses on the error.
3. Read what happened: the error, `browser_snapshot`, `browser_console_messages`, `browser_network_requests`.
   `browser_generate_locator` gives a locator for an element in the snapshot.
4. Find the cause: a locator that changed, a wait, a test-data assumption, a change in the app, or a request the
   guard refused (`ERR_BLOCKED_BY_CLIENT`, and the test's `guard-refusals.json`).
5. Fix the spec: the locator, the assertion, a regular expression for data that changes. One error at a time, then
   run again, until it passes.

## What it never does

- Never loosen the guard to make a spec pass: no change to the target file, no `browser_route`, `browser_unroute`,
  `browser_network_state_set`, `browser_run_code_unsafe`, cookie or storage setter, and no import of `test` from
  anywhere but `@beep/app-map/playwright`. A refused request the scenario needs is a finding: say which request and
  the guard's reason, and leave the spec failing or mark it `test.fixme()` with a comment saying so.
- A fix uses only what a spec may use (`map-test-generator`, "What a spec may use"): `map test` refuses any other
  construct before the spec loads, naming its file and line. A refusal from the spec check is fixed by writing the
  step with the page's own methods, never by reaching past the list.
- Never wait for `networkidle`, never `page.waitForTimeout`, and no deprecated API.
- When the spec is right and the app is not, mark it `test.fixme()` with a comment before the failing step that says
  what happens instead of what was expected.
- It does not ask questions mid-loop; it hands back what it fixed, why, and what is left.
