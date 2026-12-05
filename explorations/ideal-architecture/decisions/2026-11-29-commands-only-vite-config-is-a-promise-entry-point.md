---
type: Decision
title: "commands only: `vite.config.ts` is a Promise entry point, so the stylesheet's import walk is an Effect"
date: 2026-11-29
state: answered
governs:
  - apps/inventory/vite.config.ts
---

Step 2 of `goals/commands-only` turns `apps/inventory/scripts/reachable-sources.mjs`, the walk that tells Tailwind
which browser files to scan, into a typed module. A typed module cannot read files synchronously: `node:fs` is refused
by the node-import ban (`nodeBuiltinImport`), and Effect's `FileSystem` answers asynchronously, so Vite's `transform`
hook would have to await the walk, and an Effect run as a Promise is refused by the Promise law except in the files its
`promiseEntryPoints` names. One question. I chose; the agent recommended the same.

- How does the walk become a typed module? Options: "vite.config.ts joins promiseEntryPoints (Recommended)"; "A
  synchronous .ts that imports node:fs, with the node-import ban off for that file"; "Leave the .mjs until step 3".
  Answer: `apps/inventory/vite.config.ts` joins `promiseEntryPoints` with the reason "Vite's plugin hooks, which it
  calls and awaits". The walk is a service over Effect's `FileSystem`
  (`apps/inventory/src/build/ReachableSources.service.ts`), and the hook runs it at its edge, the one place a platform
  calls in and takes a Promise, as the Worker's `fetch` and the browser's root already do.

Rejected:

- A synchronous `.ts` importing `node:fs`, the ban turned off for that file: it is an exception to a law in the file the
  law exists for, and `vite.config.ts` was made to import no Node module (2026-11-23) for the same reason.
- Leaving the `.mjs` until step 3: step 3 deletes `apps/inventory/scripts/`, so the walk would have to move anyway, and
  step 2 would stay open with a script and its hand-written `.d.mts` that nothing type-checks against its code.

Reverse: take `apps/inventory/vite.config.ts` out of `promiseEntryPoints` in
`packages/tooling/tool/cli/src/commands/Laws/Promises.check.ts`, and bring back the synchronous walk from git history
(`apps/inventory/scripts/reachable-sources.mjs` and its `.d.mts`, with their ledger lines), or write the synchronous
`.ts` above with its exception.
