/**
 * What the two reads of an import's review share: how many bytes an answer of theirs holds, and the upload the import
 * was staged from, which a read asked before `DraftRows` has written the draft goes by.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { Import } from "../Import/Import.aggregate.ts"
import type { ImportNotFound } from "../Import/Import.rejection.ts"
import { notThere } from "../Import/ImportReader.rules.ts"
import type { ImportStatus } from "../Import/ImportStatus.view.ts"
import * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"

/**
 * The bytes of JSON an answer is filled up to, 12 MiB: Effect's RPC client refuses a message over 16 MiB, and the rest
 * is left for the decisions a person goes on to make, which are never cut.
 *
 * @category constants
 */
export const answerBytes = 12 * 1024 * 1024

/**
 * The event an import was staged with, which names its upload; `ImportNotFound` when nothing was staged.
 *
 * @category getters
 */
export const stagingOf = Effect.fnUntraced(function* ({
  importId,
  status
}: {
  readonly importId: ImportKey
  readonly status: Context.Service.Shape<typeof ImportStatus>
}): Effect.fn.Return<ImportStaged.Event, ImportNotFound | StorageUnavailable> {
  const page = yield* status.list(Import.ref(importId), { take: 1 })
  const first = A.head(page.entries)
  if (O.isNone(first) || !ImportStaged.Event.is(first.value.event)) return yield* notThere
  return first.value.event
})
