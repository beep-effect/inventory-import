---
type: Research
title: From a task to a legal import
description: A measured documentation model sample and a proposed agent comparison against repository search.
---

# From a task to a legal import

I ran `bun run beep docs model --package @beep/config-file` at `14416cbc45`. The [model builder](../../../packages/tooling/tool/cli/src/commands/Docs/DocModel.task.ts)
reported 1,884 ms, 15 modules, 157 records and 29 links with zero unresolved. Twelve modules had `public: true`.
Three internal entries lacked that affirmative flag. `ConfigEvent` had a lead and no `whenToUse`.
This measures extraction once. It says nothing yet about agent speed.

## Proposed query

For a query about config loading events, resolve the [manifest](../../../packages/foundation/capability/config-file/package.json)
against the working tree and return the following for a permitted caller.

- `import { ConfigEventPayload } from "@beep/config-file/ConfigEvent"` as used by [a real consumer test](../../../packages/foundation/capability/config-file/test/support/eventName.ts).
- [Defining source](../../../packages/foundation/capability/config-file/src/ConfigEvent.ts), purpose from the module
  lead when the use case is absent, and the caller's boundary and dependency status.
- Separate importable symbols from members and type-only names. Rank exact public path and symbol matches ahead
  of prose. Return a bounded result with optional expansion, stable JSON and a concise text rendering.

Use current files and resolved exports for eligibility. Join documentation by package, source and symbol. Invalidate
on manifest, source, dependency or boundary changes. A stale model must never resurrect a deleted key. Distinguish
a missing dependency from a forbidden layer and an unknown caller. Never suggest an internal path as a workaround.
Resolve paths without executing package initialization.

## How to know whether this helps

[Evaluating AGENTS.md](https://arxiv.org/abs/2602.11988) found higher average cost without consistent success gains
from additional repository context. It did not test this CLI. Compare targeted lookup with ordinary search before
claiming a benefit.

Use the same checkout, model, effort and task budget in fresh sessions. Randomize order and repeat paired tasks.
Include exact keys with hidden role suffixes, nested kind patterns, an ambiguous symbol, browser versus host,
a missing dependency, a renamed export, an internal-only helper and a cold cache. Score against actual consumer
resolution and boundary checks. Count wrong imports, first correct import time, files opened, tool calls and
input tokens. Report cold and warm latency separately, median and tail, including failures. Require zero private
or forbidden recommendations and no loss of task accuracy. Adopt as the preferred path only if it also reduces
median time or tokens. Keep the raw task results for review.
