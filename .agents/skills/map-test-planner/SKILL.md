---
name: map-test-planner
description: Plan the browser tests of a mapped app behind the mapping guard - explore it through the guarded test MCP server (`bun run beep map test --mcp`) and save a plan of scenarios, each with steps and expected results, in the target's spec folder. Use when asked to plan tests or flows of a target app that has a target file, before map-test-generator writes them. Not for this repository's own vitest tests.
---

# Plan a target's tests behind the guard

Ported by hand from the `playwright-test-planner` agent that `playwright init-agents --loop=claude` writes for
Playwright 1.65.2. Its pinned model is dropped: the skill runs on the session's model. Its tools come from the guarded
test MCP server below, never from an `npx` entry. After a Playwright update, run `init-agents` into `.scratch/` again
and port what changed (goals/app-mapping-tools, step 23).

## 1. Start the guarded test MCP server

The planner's browser is Playwright Test's, opened by the package's `playwright.config.ts` and its guarded fixture:
every request is judged by the target's guard, writes are refused, sockets are closed, one worker, the target's
session lock held. Add it to your session (one at a time per target: a second one is refused the lock):

```sh
claude mcp add playwright-test -- bun run beep map test --mcp --target <target.json>
codex mcp add playwright-test -- bun run beep map test --mcp --target <target.json>
```

Other agents (Grok, Cursor, Junie, Antigravity) register the same command as a stdio MCP server named
`playwright-test`. It is not a `bunx` entry: a second copy of `@playwright/test` cannot load the guarded fixture
(Playwright refuses with "two different versions of @playwright/test"), so the server must be the package's own.

The spec folder is `specs/` beside the target file. For an outside target that folder is outside every repository;
`map test` refuses a spec folder inside one, except this package's own `targets/specs/`.

## 2. Explore

- Call `planner_setup_page` once, with the folder's seed spec (`seedFile`), before any other tool. A seed is one test
  that opens the first page and imports `test` from `@beep/app-map/playwright`, and uses only what a spec may use
  (`map-test-generator`, "What a spec may use"): `map test` refuses it otherwise.
- Read the page with `browser_snapshot`; screenshots only when a snapshot cannot say it.
- Walk the interface with the `browser_*` tools: its forms, its navigation, what each control does.
- Check `browser_network_requests` after each step. A request the guard refused fails as `ERR_BLOCKED_BY_CLIENT`;
  each is also named in the test's `guard-refusals.json`. A refused write is part of what the plan describes.
- Never call `browser_route`, `browser_unroute`, `browser_network_state_set`, `browser_run_code_unsafe`, the cookie or
  storage setters, or `browser_set_storage_state`: each can step around the guard or put a session in by hand.

## 3. Write the scenarios

Each scenario has a title, numbered steps, the expected result of each step, its starting state (always a fresh
one) and what fails it. Cover the main paths, the edges and the errors, including what the guard refuses. Scenarios
are independent and run in any order. A step that would need a write the guard refuses says so; it is never planned
around.

## 4. Save the plan

Save it with `planner_save_plan`: `fileName` is `<spec folder>/<name>.plan.md`, each test's `file` a
`<spec folder>/<scenario>.spec.ts`, each suite's `seedFile` the seed. Then hand the plan to `map-test-generator`.
