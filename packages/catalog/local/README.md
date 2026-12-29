# @inventory/catalog-local

Keep private CSV drafts and their pending actions together in one browser worker, beside a copy of the
organization's inventory where the server offers one.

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

## The copy of the inventory

Start the worker with `Start.cases.Serve.make({ enrollment, feed: true })` when the server offers the feed. Without
`feed` the worker makes no request. `Compare.make({ skus })` is answered with a `Compared` reply: the
items found under those SKU keys and the `Coverage` they belong to, with the time of the last check. A key without an
item is absent only when the coverage is `Verified`. An owner from an older release drops the question without a
reply, so a page must take no answer in time for no copy. The worker does not announce a change of coverage, so ask again.

The reader stores each answer's items and its place in one transaction. The items are shown only after generation,
count, digest and the head of the inventory's own log all match the marker. A refetch, a lost change or an answer
nobody can read empties what the feed sent and reads it again. The items last found complete, their time and every
draft stay.

### What the server must answer

Both requests are `GET` on the page's own origin, with the session's cookie, `cache: no-store` and redirects refused.
Both carry `x-offline-scope`, the scope of the prepared membership. It grants nothing: the server decides from the
session which organization is read and refuses a scope that is not its own. A 429 or a 5xx on the
Shape is tried again by the client itself. Any other refusal keeps the copy, ends that reading and starts another after
a pause that doubles from one second to a minute. A 400 to a stored `offset` means that the server does not know the
place, and the copy is read again from its start: never answer 400 for a question of access. Five minutes without an
answer also end a reading.

`GET /api/inventory-comparison/shape` goes to the Shape of the organization.

| Part | Contract |
| --- | --- |
| Query | Only `offset`, `handle`, `live`, `cursor`, `expired_handle` and `cache-buster`. The first request is `offset=-1`. The server adds the table, the filter, the columns, `replica=full` and the log mode |
| Filter | The organization **and** its published generation, as `ShapeScope` answers. The feed's key has no generation, so with the organization alone two builds of one item collide here. A newly published generation is a new Shape |
| Columns | `kind`, `item`, `generation` and `body`, each `text` in `electric-schema`, or a type the client leaves as text |
| Item row | `kind` is `Item`, `item` is `<organization>/<sku>`, `body` is a `ComparisonRecord` as JSON text |
| Marker row | `kind` is `Coverage`, `item` is the organization, `body` is a `CoverageMarker` as JSON text and `generation` is the marker's own |
| Messages | `insert` and `update` carry the whole row, `delete` at least `kind` and `item`. Controls are `up-to-date`, `must-refetch` and `snapshot-end`. Anything else makes the reader start again |
| Headers | `electric-handle` and `electric-offset` always, `electric-schema` when not live, `electric-cursor` when live and `electric-up-to-date` at the end. Pass them on unchanged |
| A new Shape | Status 409 with the new `electric-handle` and `[{"headers":{"control":"must-refetch"}}]` |

`GET /api/inventory-comparison/head` answers 200 with a `ScopeHead` as JSON, read from D1 and never from the Shape:
`{ "organizationId", "source", "position" }`. It is asked after each `up-to-date` and must answer within 30 seconds.
A position ahead of the marker's leaves the copy `Behind`.

## Boundaries

The two public modules expose typed commands and the worker connection. Only the worker loads the feed's client, the
[database driver](../../drivers/pglite/README.md) and the private tables. This package has no upload or Confirm
command. The browser must verify the membership before displaying a reply.

## Verify

Run `bun run test` here to exercise a real PGlite database with ordered chunks, manual matching, edits,
stale revisions, failed transactions and branching history. The copy is read with the real client from a Shape server
the tests answer by hand. Run `bun run check` to check the worker and tests.

## Related docs

- [Inventory copy goal](../../../goals/inventory-comparison-feed/SPEC.md)
- [Private draft goal](../../../goals/offline-import-draft/SPEC.md)
- [Worker and database boundary](../../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md)
