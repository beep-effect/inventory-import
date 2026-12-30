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
import { asRemoved } from "./Sharing.rules.ts"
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
 * Where sharing was off when the offline workspace last checked, the device can send none of them, so none holds Import
 * back.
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

/** Writes what changed about the import on the rows of this member that became it, and nothing where nothing did. */
const rewrite = (
  input: Which & { readonly change: (found: { readonly known: Handover; readonly row: Prepared }) => Handover }
): Effect.Effect<void, OfflineRefusal> =>
  withIndex(
    Effect.fnUntraced(function* ({ index, put }: IndexChange): Effect.fn.Return<void, OfflineRefusal> {
      const noted = A.map(index.entries, (row) =>
        isOf(input)(row)
          ? Prepared.make(
              Struct.assign(row, { handover: O.map(row.handover, (known) => input.change({ known, row })) })
            )
          : row
      )
      if (!Eq.equals(noted, index.entries)) yield* put(OfflineIndex.make({ active: index.active, entries: noted }))
    })
  )

/**
 * Writes down what the online page read of the import: how often it was confirmed, and that its stored Result was shown.
 *
 * **Details**
 *
 * The offline workspace lets its copy go once the Result was read here. A Result shown while a choice is missing from it
 * does not count, for the offline page still has that choice to name. Neither does one shown after the import was removed:
 * an online tab may show the old Result until it hears of that.
 *
 * @category programs
 */
export const noteImport = ({
  importId,
  member,
  opening,
  resultShown
}: Which & { readonly opening: number; readonly resultShown: boolean }): Effect.Effect<void, OfflineRefusal> =>
  rewrite({
    importId,
    member,
    change: ({ known, row }) => {
      const complete = resultShown && row.pending === 0 && !row.pressing && known.omitted === 0
      return Handover.make(
        Struct.assign(known, {
          opening: Num.max(known.opening, opening),
          resultRead: !known.removed && (known.resultRead || complete)
        })
      )
    }
  })

/**
 * Writes down that the offline page read the import from the server itself, and how often it was confirmed. Only this
 * takes a removal back. The online page must not, for it may still show what it read before.
 *
 * **Details**
 *
 * `isCurrent` is asked while the index is held. A read that the page has given up says nothing, for a later one may
 * have found that the import is gone.
 *
 * @category programs
 */
export const noteFound = ({
  isCurrent,
  opening,
  ...which
}: Which & { readonly opening: number; readonly isCurrent: () => boolean }): Effect.Effect<void, OfflineRefusal> =>
  rewrite({
    ...which,
    change: ({ known }) =>
      isCurrent()
        ? Handover.make(Struct.assign(known, { opening: Num.max(known.opening, opening), removed: false }))
        : known
  })

/**
 * Forgets that the Result of an import was read here, once the server said that the import is gone. The copy on this
 * device is then the only one, and a Result read before must not let it go. The index keeps the removal, so that a page
 * opened again without a connection knows of it.
 *
 * @category programs
 */
export const forgetResult = (which: Which): Effect.Effect<void, OfflineRefusal> =>
  rewrite({ ...which, change: ({ known }) => asRemoved(known) })
