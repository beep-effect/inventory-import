---
type: Decision
title: "The test MCP server is registered per session"
date: 2026-12-05
state: answered
decides: goals/app-mapping-tools#23
chose: benjamin
asked: dialog
options:
  - "Per session"
  - "Every session"
  - "Pinned bunx anyway"
recommended: "Per session"
answer: "Per session"
---

# The test MCP server is registered per session

I chose; the agent recommended the same.

## Question

The brief (Pull request 5, item 4) asks for the planner, generator and healer's MCP entry written as a pinned `bunx`
one. A `bunx` copy of `@playwright/test` cannot load the guarded fixture, so the entry is
`bun run beep map test --mcp --target <file>`. Should it be registered in `.mcp.json` and `.codex/config.toml` for
every session, added per session by the skills, or kept as `bunx` by reworking the fixture?

## Answer

Per session. The `map-test-*` skills tell the agent to add `playwright-test` with `claude mcp add` or
`codex mcp add ... -- bun run beep map test --mcp --target <file>`, so only a session that needs it takes the target's
lock.

The brief's pinned `bunx` wording could not hold. A `bunx` entry is a second copy of `@playwright/test` (1.65.2, the
same version as the workspace's), and the guarded fixture imports the workspace's copy. Playwright keeps its suite
state per loaded copy, so the `bunx` runner refused the seed's `test.describe()` with "You have two different versions
of @playwright/test" and listed no test. The exact message and the paths of both copies are in the
[step 23 trial record](../../../goals/app-mapping-tools/history/2026-12-05-map-test.md#why-the-entry-is-not-bunx).
A Playwright MCP entry that needs no guarded fixture stays pinned under `bunx`: the repository's `playwright` entry
(`@playwright/mcp@0.0.85`) is unchanged, and the ported skills use none.
