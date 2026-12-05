---
name: map-test-generator
description: Write a Playwright spec for one scenario of a map-test-planner plan by performing its steps live through the guarded test MCP server (`bun run beep map test --mcp`), then replay it with `bun run beep map test`. Use when a plan in a target's spec folder needs its specs written. Not for this repository's own vitest tests.
---

# Write a target's spec behind the guard

Ported by hand from the `playwright-test-generator` agent that `playwright init-agents --loop=claude` writes for
Playwright 1.65.2. Its pinned model is dropped; its tools come from the guarded test MCP server that
`map-test-planner` section 1 starts (`bun run beep map test --mcp --target <target.json>`). After a Playwright update,
run `init-agents` into `.scratch/` again and port what changed.

## For each scenario

1. Read its steps and expected results from the plan.
2. Call `generator_setup_page` with the plan and the seed (`seedFile`).
3. For each step and each expected result, perform it live with a `browser_*` tool, the step's text as the call's
   `intent`: `browser_click`, `browser_type`, `browser_fill_form`, `browser_select_option`, `browser_press_key`, and the
   checks `browser_verify_element_visible`, `browser_verify_text_visible`, `browser_verify_list_visible`,
   `browser_verify_value`. Never `browser_route`, `browser_unroute`, `browser_network_state_set`,
   `browser_run_code_unsafe` or a cookie or storage setter.
4. Read the log with `generator_read_log`, and at once write the spec with `generator_write_test`.

## The spec

- One test a file, its name the scenario's name made safe for a file system, in the plan's spec folder.
- `import { expect, test } from "@beep/app-map/playwright"`, never from `@playwright/test`: that import is the guard.
- The test sits in a `describe` named for the plan's top-level item, and its title is the scenario's.
- A comment with the step's text before each step, once per step.
- The locators and waits the log used. Never `page.waitForTimeout`, `page.waitForLoadState`, `page.waitForNavigation`
  or `page.evaluate`.
- A module header (`/** ... @packageDocumentation */`) that names the plan and the seed, and the repository's format
  (double quotes, no semicolons) when the folder is this package's own.

## From a recording

`bun run beep map record --target <target.json> --url <start>` opens the guarded browser headed and paused in
Playwright's inspector; its Record button writes the flow as code while the guard judges every request. Copy that code
into a spec in the folder, change its import to `@beep/app-map/playwright` (the recorder writes `@playwright/test`),
and give it the module header and step comments above. The run's folder it prints keeps the trace and the refusals.

## Replay it

```sh
bun run beep map test --target <target.json>
```

One worker, a trace of every test, the system's Chrome, the target's lock held. It prints the run's folder (under the
target's raw folder, outside every repository): `report.json`, and `results/<test>/trace.zip` for each test. The
requests the guard refused are attached to each test as `guard-refusals.json`. A failing spec goes to
`map-test-healer`.
