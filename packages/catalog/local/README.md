# @inventory/catalog-local

Keep private file drafts, from a CSV or a workbook, and their pending actions together in one browser worker, beside a copy of the
organization's inventory where the server offers one.

## Use

```ts
import { Command, Draft, Start } from "@inventory/catalog-local/Draft"
import { candidate } from "@inventory/catalog-local/Workspace"
```

Pass `Start.cases.Serve.make({ enrollment })` to `candidate` after checking the enrollment. It answers the worker,
or none when the browser refuses one. The owning page answers each permission challenge over the worker’s dedicated
port. Only the worker holding the Web Lock serves the channel. Address `Command.cases.Read` to the announced owner.
Use `Draft.inputs` on the saved draft to restore the review table, mapping and decisions.
Each change carries the revision on screen. Undo and Redo move the boundary between pending and cancelled actions.

## When something could not be opened or saved

Each answer names its reason in one word. None carries a value, a statement or a file name.

| Where | Word | What was found |
| --- | --- | --- |
| `Unopened.because`, sent by the worker just before `Unavailable` | `Newer` | A newer build saved this work. Opening it again with this build does not help |
| | `NotUpgraded` | The upgrade failed and was rolled back, or the list of versions could not be read |
| | `NotOpened` | Anything else, also a page that refused the permission |
| `Failed.because`, the answer to a request | `Full` | The browser had no room, also after the rescue below. Nothing of the change was stored |
| | `Refused` | The change is out of date or not allowed, or the browser refused it for another reason |
| | `Unreadable` | The stored draft is damaged. Its rows stay, and every request for it gets this answer |
| `Owner.access` | `Reading` | The last save can be read. The disk was full when the worker last looked |

When a request changes the access, the worker posts its greeting again just before the answer. So every tab knows
whether the worker can write, also one that asked nothing. A tab that is asking who serves it takes it for its answer:
it names the same owner.

A page made before these words existed reads an answer as it did. An answer without them decodes as `Refused` and
`Writing`.

### The rescue of a save

Preparing a browser stores a reserve of 8 MB in a database of its own, named by `Enrollment.reserve(scope)`. A start that
can write makes it when it is missing. A reserve that does not fit refuses neither: work goes on without one.

When a change finds the disk full, the worker asks the page again whether it may write, stops the feed and the sender,
discards the engine, deletes the reserve, opens the last save and tries the change once more. Only then it answers. The
Web Lock is held throughout, and nothing the person saved is deleted to make room.

- After a rescue that saved, the feed and the sender start again by themselves. The feed goes on from its last stored
  place, and a request that may have gone out is sent again under its own id.
- After one that did not, both wait until a change is saved. Questions are answered from the last save, opened for
  reading only. Every later change is tried again, whatever the browser gave as its reason.
- After each saved change and each stored answer of the feed, the worker has the database's log shortened when it is
  long. The room of the reserve would otherwise not do for opening the last save.
- The reserve is not made again until the next start, because the next change may need its room.

To remove a membership's data from the browser, delete `Enrollment.reserve(scope)` too.

## The copy of the inventory

Start the worker with `Start.cases.Serve.make({ enrollment, feed: true })` when the server offers the feed. Without
`feed` the worker does not read it. `Compare.make({ skus })` is answered with a `Compared` reply: the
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

## Sharing a draft

A draft stays on the device until the person shares it. `sharesAs` on `Start.cases.Serve` names the member and the
organization the draft was made for, as `<member>/<organization>`. Without it the worker sends no draft, also not one
that was shared earlier. `SharingCommand` has what the person decides. Each command is saved before it is answered:

| Command | What it does |
| --- | --- |
| `Share` | Records the draft as shared, with every press in force as a choice. The worker then uploads the file and sends the choices in order |
| `Pause`, `Resume` | Stops and starts the sending. A refusal for the member's role pauses too, and only `Resume` ends that |
| `UseMine`, `UseTheirs` | Answers a held choice. Pass the hold the screen showed: a newer one is left for the person |
| `Opened` | Saves how often the import had been confirmed, as an online review read it. The next choice counts from there. One that waits keeps its older opening, and the next delivery drops it by name |
| `LetGo` | Deletes the draft, its choices and their delivery from the device, if no press was saved after the `revision` it names. The copied inventory stays |

`Saved` answers with `sharing`, the state of the file and of each choice. `kept` says why a command changed nothing:
`AlreadyShared` for the Undo of a choice the import has, `AlreadySo` for the Undo of one the import recorded nothing for
because it read that way before, `Uncertain` for letting go while an outcome is not known,
`NotShared` for a draft only this device has, `Changed` for letting go of a draft with a newer press. Undo of a choice that was never sent stays on the device, and Redo brings
it back.

`Delivered` goes to every tab when a delivery saved a step. It answers no request: its `tab` is the worker's own id. The
worker saves "sent" before each request and the answer after it, and answers tabs in between. A choice without an answer
is uncertain and is sent again under the same id. When a save fails nothing is sent until one succeeds.

Every request goes to the page's own origin with the session's cookie and `x-page-member`, which holds `sharesAs`. The
server must refuse a session that is anyone else's.

| Request | Path |
| --- | --- |
| Begin an upload, send a piece, finish it | `POST /api/v1/imports/uploads`, `PUT …/<id>/chunks`, `POST …/<id>/finish` |
| Read the review, send a choice, withdraw it or take it back | The model's member API at `/api/model/catalog/member` |

An Undo of an uncertain choice withdraws it under the choice's own id, and then sends the choice once more under its
first request id. The answer to that says which came first: a withdrawn choice is cancelled, and one the import had
recorded is taken back. An upload that expired or was discarded starts again under a key made from its own id, so a
device that lost its last save still makes one import of the file.

## How large a draft can be

An import takes 3,000 rows at most, offline as online, and the reader refuses a longer file before anything is saved.
A draft saved before that limit may hold up to 50,000 rows and still opens.

How long a person waits goes by the number of cells. These were read in Chromium on one Linux machine, not a
promise for others. The first two rows are the highest of three runs, the others single runs. Those above 3,000 rows
were made before the limit:

| Draft | An edit, until the page rests | Most memory of the page's process |
| --- | --- | --- |
| 3,000 long rows, a CSV of 10,433,553 bytes | 1.4 s | 1.3 GB |
| 3,000 rows of 8 columns beside 20,000 copied items | 1.8 s | 1.1 GB |
| 5,000 rows of 8 columns | 1.4 s | 1.0 GB |
| 3,000 rows of 180 columns, every cell filled | 5 s | 1.8 GB |
| 50,000 long rows, a CSV of 10,458,077 bytes | 14 s | 2.6 GB |
| 50,000 rows of 15 columns beside 20,000 copied items | 20 s | 3.3 GB |
| 50,000 rows of 145 columns, most cells empty | 74 s | 4.5 GB |

A tab waits three minutes for one answer of the worker, and the worker one minute for the page to say that it may still
store. See [three runs of every file](../../../goals/offline-import-readiness/history/2026-12-31-three-runs-of-every-file.md),
[the first readings](../../../goals/offline-import-readiness/history/2026-12-31-the-page-measured.md) and
[what limits a draft](../../../goals/offline-import-readiness/history/2026-12-31-the-limits-of-a-draft.md).

## Boundaries

The two public modules expose typed commands and the worker connection. Only the worker loads the feed's client, the
[database driver](../../drivers/pglite/README.md) and the private tables. This package has no Confirm command. The browser must verify the membership before displaying a reply.

## Verify

Run `bun run test` here to exercise a real PGlite database with ordered chunks, manual matching, edits,
stale revisions, failed transactions, a full disk and branching history. The full disk there is a stand-in that rolls a
refused save back. What happens to the files is tested in the driver. The copy is read with the real client from a Shape server
the tests answer by hand. The sender runs against a server in memory that loses, delays and repeats answers. Run `bun run check` to check the worker and tests.
In a real browser, the [offline-import-readiness journey](../../../docs/commands.md) fills the disk, clears the storage,
goes back to an older version and interrupts a first save.

## Related docs

- [Inventory copy goal](../../../goals/inventory-comparison-feed/SPEC.md)
- [Sharing goal](../../../goals/offline-import-sharing/SPEC.md)
- [Readiness goal](../../../goals/offline-import-readiness/SPEC.md)
- [Private draft goal](../../../goals/offline-import-draft/SPEC.md)
- [Worker and database boundary](../../../explorations/ideal-architecture/decisions/2026-12-21-local-import-database-boundary.md)
