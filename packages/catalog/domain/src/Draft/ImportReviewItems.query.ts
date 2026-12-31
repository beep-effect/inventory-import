/**
 * The stored items one import's review is compared against, paged: the ones `ImportReview` had no room for, asked with
 * its `itemsAfter` as the cursor, or all of them from the start. A page ends where its answer would grow past
 * `answerBytes`, so a file of 50,000 items the organization already has is read in a few pages of some megabytes, not
 * in one answer no client takes.
 *
 * **Details**
 *
 * The one thing not to break: a page is read after the review, never before it. The items here are as stored now, and
 * the review's `press.shown` is the digest of what they were when it was read. An item changed between the two is shown
 * as it is now, and the confirm that names the older digest is refused, so nobody confirms what they did not see.
 *
 * Who may read it: as `ImportReview`, every member of the import's organization while the record holds them; the
 * handler checks it itself and answers anybody else `ImportNotFound`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import { notThere, requireReader } from "../Import/ImportReader.rules.ts"
import { ImportStatus } from "../Import/ImportStatus.view.ts"
import { storedPageOf } from "../Review/StoredUnderFile.rules.ts"
import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { DraftRows } from "./DraftRows.projection.ts"
import { DraftStore } from "./DraftStore.port.ts"
import { answerBytes, stagingOf } from "./ReviewAnswer.rules.ts"

/** The most items one page holds; its bytes end it first unless the items are very small. */
const mostItems = 50_000
/** How many items are read at once: a page of small items is a few reads, and one of large items holds little more. */
const readAtOnce = 5_000

/**
 * The stored items one import's file names, by SKU key, which its review compares the rows with: those an ImportReview answer had no room for
 *
 * **Details**
 *
 * One page of the organization's stored items under a cell of the import's file, by SKU key.
 *
 * As many as fit the answer, 50,000 at most, or fewer when the caller says so.
 *
 * @category models
 */
export class ImportReviewItems extends Domain.Query(
  "ImportReviewItems",
  {
    input: { importId: ImportKey.annotateKey({ description: "The import whose stored items are read" }) },
    success: ItemFields,
    paged: true,
    waitsFor: [DraftRows],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("ImportReviewItems", {
    description:
      "The stored items one import's file names, by SKU key, which its review compares the rows with: those an ImportReview answer had no room for"
  })
) {}

/**
 * The handler of `ImportReviewItems`: the same check as `ImportReview`'s, then the items under the file's cells as
 * they are stored now, from the cursor on.
 *
 * @category layers
 */
export const ImportReviewItemsLive = ImportReviewItems.toLayer(
  Effect.gen(function* () {
    const store = yield* DraftStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    const status = yield* ImportStatus
    return Effect.fn("ImportReviewItems.read")(function* (
      { importId },
      { after, take }
    ): Effect.fn.Return<Domain.Query.Page<ItemFields>, ImportNotFound | StorageUnavailable, CurrentActor> {
      yield* requireReader({ state: yield* imports.get(Import.ref(importId)), sessions })
      const staging = yield* Effect.asSome(stagingOf({ status, importId }))
      const named = yield* store.itemsNamed({ importId, staging })
      // No file: the import was removed since its review's first answer. An empty last page would end that review as
      // whole with items missing, each of them shown as new.
      if (O.isNone(named)) return yield* notThere
      const { items, itemsAfter } = yield* storedPageOf({
        ...named.value,
        after: O.fromUndefinedOr(after),
        bytes: answerBytes,
        take,
        atOnce: readAtOnce
      })
      return { entries: items, cursor: O.isSome(itemsAfter) ? itemsAfter.value : null }
    })
  }),
  { take: { default: mostItems, max: mostItems } }
)
