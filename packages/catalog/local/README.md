# @inventory/catalog-local

Keep private CSV drafts and their pending actions together in one browser worker.

## Use

```ts
import { Command, Draft, Start } from "@inventory/catalog-local/Draft"
import { candidate } from "@inventory/catalog-local/Workspace"
```

Pass `Start.cases.Serve.make({ enrollment })` to `candidate` after checking the enrollment. The owning page
answers each permission challenge over the worker’s dedicated port. Only the worker holding the Web Lock
serves the channel. Address `Command.cases.Read` to the announced owner.
Use `Draft.inputs` on the saved draft to restore the review table, mapping and decisions.
Each change carries the revision on screen. Undo and Redo move the boundary between pending and cancelled actions.

## Boundaries

The two public modules expose typed commands and the worker connection. Only the worker loads the
[database driver](../../drivers/pglite/README.md) and the private tables. This package has no upload or Confirm
command. The browser must verify the membership before displaying a reply.

## Verify

Run `bun run test` here to exercise a real PGlite database with ordered chunks, manual matching, edits,
stale revisions, failed transactions and branching history. Run `bun run check` to check the worker and tests.

## Related docs

- [Private draft goal](../../../goals/offline-import-draft/SPEC.md)
- [Worker and database boundary](../../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md)
