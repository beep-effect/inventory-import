---
type: History
title: Retries, the upload deadline and a removed reader
description: Which checks failed when a deadline, a command receipt or a live refusal changed.
---

# Retries, the upload deadline and a removed reader

On December 22 I ran the catalog tests on dankserver with temporary changes
in an isolated copy of the sources. I restored each change before making the next one.
These tests were not seen on screen.

## Memory and the two APIs

Seven suites passed 51 cases together, including the following checks.

- [Upload deadlines](../../../packages/catalog/domain/test/DeadlineRetries.story.test.ts).
  The memory host schedules the same command for one second in the test.
  It records no expiry by 999 milliseconds, one at 1,000, then none in the next second.
  Scheduling it at 999 or 1,001 instead broke that test. With the scheduler unavailable
  throughout, the story reports one accepted upload and four attempts under the same key.
  Stopping after two retries broke this case.
- [Item writes](../../../packages/catalog/domain/test/CreateItems.test.ts).
  A held piece keeps the import unfinished. When the rows catch up, all 70 are stored.
  An edit after review leaves the new value intact and the writer counts the row as skipped.
  Substituting Running in the completion check after comparing the replay with the
  original result broke the test while preserving the result counts.
- [Removal](../../../packages/catalog/domain/test/ReopenRemove.api.test.ts).
  A retry under the same command ID gets the original receipt. A second press
  gets NotOpen. Neither adds a commit or an activity line. Changing the retry ID
  and substituting NotPermitted for NotOpen separately broke that case alone.
- [Import status and acts](../../../packages/catalog/domain/test/ImportStatus.api.test.ts).
  A member removed while following an import receives no next change. Bypassing
  ImportStatus validation prevented the watch from ending, and the focused test timed out.

The other three suites covered [the confirm press](../../../packages/catalog/domain/test/ConfirmPress.api.test.ts),
[act replies](../../../packages/catalog/domain/test/ActReplies.api.test.ts) and
[retrying failed policy starts](../../../packages/catalog/domain/test/PolicyRetries.story.test.ts).
The [take-back tests](../../../packages/catalog/domain/test/TakeBackItems.test.ts)
also passed all five cases in a separate run.

## The open page

All ten [reader refusal tests](../../../packages/catalog/web/test/Import/ReaderRefused.test.ts)
passed. The Items watch receives a pending take-back before the refusal. Refusing the watch
before the first status or ignoring the refusal both broke the cases
for a removed reader. A new session for another member or nobody leaves the page.
The same member can start a new watch and be refused again.

## The catalog boundary

On beep-worker I temporarily imported the Access member API in
[Catalog](../../../packages/catalog/domain/src/Catalog.model.ts). The command
`bun run beep laws boundaries` exited 1 and named the undeclared dependency
on `@inventory/access-domain`. I restored the model before the next check.

## Local Workers

On beep-worker at `8186b306a8`, the [stack suite](../../../apps/inventory/test/stack/Stack.slow.test.ts)
passed all six selected tests in 296 seconds. Four others were skipped.
The dev stack used only its synthetic accounts.

- The messy sample recorded the second DecideRow on the import and row 18.
  Its ItemsWritten event, Result and paged list agreed on 155 creations from 200 rows.
  The direct staging test read the import through the site. An editor who retried the
  final upload request through the site got the original result and one ImportStaged event.
- I read the only workflow execution in the local Catalog object's SQLite files,
  for the second organization. Its execution ID matched the key in its payload.
  I decoded the stored result with Alchemy's `decodeResult(CreateItems.workflow, text)`
  and `statusOf(result.exit)`, the same operation the run uses. It returned Completed
  with 155 created, 0 updated, 0 already and 45 not imported. The Worker API exposes
  no saga status, so I used the local store for this check.
- The site refused a role change without a cookie. The model Worker read the admin's
  change at its receipt. For the two quiet watches the site stopped the signed-out
  reader and the removed member. The removal case read People at the receipt and
  waited without writing to the import. The session was refused with no further frames.

### Changes that broke the stack tests

I removed the call to `Domain.setExpiry` in the session layer in an isolated run.
The People query showed the removal, but the watch stayed open until the 90-second
timeout. I restored the call.

Removing the site's MODEL binding first broke three of the four binding tests.
The editor's upload retry still passed. The site can run an in-memory model and
read its own writes when the binding is missing. I changed the test to read
the staged event from the model Worker. I also checked the row receipt's version
and asked the Worker for both recorded review steps before confirmation.

At `8d8c67636e` all four passed. With only MODEL removed all four failed.
The three Catalog checks lost the link between the site's import and the Worker's
import. The Access Worker still reported editor after the site accepted a change
to viewer. Each run used a fresh local stack. This checks the mismatch on readback.
The site may still accept a command in its own memory.

### A one-second deadline in workerd

I added a temporary case to the same local stack suite in the worker copy.
An editor began a fresh upload, waited twelve seconds and tried to stage it.
I changed only the abandoned upload duration from one hour to one second.
The attempt returned NotUploading. I read the stored events for that upload
from the local Catalog Durable Object. There was one UploadBegun followed by
one UploadExpired. The event timestamps were 1,726 milliseconds apart.

With the ordinary one-hour delay in a fresh stack the same assertion failed.
UploadBegun was followed by UploadFinished and ImportStaged. I removed
the temporary case. The application still uses the one-hour deadline.
