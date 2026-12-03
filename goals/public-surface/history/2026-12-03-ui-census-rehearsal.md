---
type: History
title: "UI package export rehearsal"
description: "The public-surface census while the catalog and app UI moves are in progress."
---

# UI package export rehearsal

At `16d187f5`, the internals report read 42 workspaces and 3,083 files. It found a missing deny entry in access-web and review. Their UI moves have landed. Each now closes its existing internal folder with the null export key required by PS-3. The remaining catalog-web and app work follows ui-grammar steps 12 and 13.

Two stacks are file entry points. Alchemy starts `AgentRecord.stack.ts` by hand and the app CLI passes `InventoryPreview.stack.ts` by path. Both paths are Fallow support entries. Like `InventoryLocal.stack.ts`, whose external file consumer warranted an exact key in commit `0489783f9`, both now have exact keys in `@beep/infra`. Their callers keep the paths they use.

The repeat census after these changes found ten findings outside vendored packages. Two are the browser foundation package’s pattern keys. Commit `d5b223e9e` retained them to keep UI consumers working until their owning lanes can change all imports together. The other eight are two internal names and six unexported files in agent-record-ingest. Its erase work changes the worker, its bucket service and their dependencies. Recount after that work lands before moving files. The Worker entry, its test fixture and its promise-law reference must move together.
