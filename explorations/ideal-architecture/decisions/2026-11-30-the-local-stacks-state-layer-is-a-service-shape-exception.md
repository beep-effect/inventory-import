---
type: Decision
title: "The local stack's state layer is an exception to the service-shape law"
date: 2026-11-30
state: answered
---

`bun run dev` keeps its data across restarts
([2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md](2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data.md))
through a layer that keeps the local database's record on disk and the rest of Alchemy's state in memory
(`packages/infra/src/InventoryLocal.stack.ts`). The service-shape law wants every layer to build `X.of({ member, … })`.
That layer provides Alchemy's own `State`, whose value is an Effect that yields the store, so it has no members to
name. One question, in a dialog. I chose; the agent recommended the same.

- What happens to the law? Options: "Add the exception (Recommended)"; "Reload from disk at start instead"; "Start
  empty each time". Answer: one entry in the law's exceptions (`serviceShapeExceptions` in
  `packages/tooling/tool/cli/src/commands/Laws/ShapeRules.check.ts`) for `packages/infra/src/InventoryLocal.stack.ts`, in
  one place, with the reason "the layer provides Alchemy's State, whose value is an Effect of the store, not a record of
  members", and nothing broader.
