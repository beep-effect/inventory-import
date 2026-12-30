/**
 * The online import page's side of the browser index: what a draft of this device still lacks in its import, and what the
 * page read of that import. It opens no draft and holds no value of a file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { DeviceChoices } from "@inventory/catalog-web/Review/DeviceChoices.atoms"
import type { MemberKey } from "@inventory/kernel/Member"

import type { IndexChange } from "./Index.browser.ts"
import { readIndex, withIndex } from "./Index.browser.ts"
import { Handover } from "./values/Handover.value.ts"
import { OfflineIndex } from "./values/OfflineIndex.value.ts"
import type { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import { Prepared } from "./values/Prepared.value.ts"

interface Which {
  readonly member: MemberKey
  readonly importId: ImportId
}

const isOf =
  ({ importId, member }: Which) =>
  (row: Prepared) =>
    row.member === member && !row.clearing && O.exists(row.handover, (known) => known.importId === importId)

/**
 * The choices this device made for the import that it still lacks, or none where no draft of this member became it.
 *
 * **Details**
 *
 * While sharing is off the device can send none of them, so none holds Import back.
 *
 * @category programs
 */
export const deviceDraft = (which: Which): Effect.Effect<O.Option<DeviceChoices>, OfflineRefusal> =>
  readIndex.pipe(
    Effect.map(({ entries }) =>
      A.findFirst(entries, isOf(which)).pipe(
        O.flatMap(({ handover, pending, pressing }) => {
          // A press without an answer may be saved, and is in neither count yet.
          const least = pressing ? 1 : 0
          return O.map(handover, ({ offered, omitted }) => ({
            importId: which.importId,
            left: offered ? Num.max(pending, least) : 0,
            omitted: Num.max(omitted, least),
            offered
          }))
        })
      )
    )
  )

/**
 * Writes down what the online page read of the import: how often it was confirmed, and that its stored Result was shown.
 *
 * **Details**
 *
 * The offline workspace lets its copy go once the Result was read here. A Result shown while a choice is missing from it
 * does not count, for the offline page still has that choice to name.
 *
 * @category programs
 */
export const noteImport = (
  input: Which & { readonly opening: number; readonly resultShown: boolean }
): Effect.Effect<void, OfflineRefusal> =>
  withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
      const noted = A.map(index.entries, (row) => {
        if (!isOf(input)(row)) return row
        const complete = input.resultShown && row.pending === 0 && !row.pressing
        const handover = O.map(row.handover, (known) =>
          Handover.make({
            importId: known.importId,
            omitted: known.omitted,
            offered: known.offered,
            opening: Num.max(known.opening, input.opening),
            resultRead: known.resultRead || (complete && known.omitted === 0)
          })
        )
        return Prepared.make(Struct.assign(row, { handover }))
      })
      if (!Eq.equals(noted, index.entries)) yield* put(OfflineIndex.make({ active: index.active, entries: noted }))
    })
  )
