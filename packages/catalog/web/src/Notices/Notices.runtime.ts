/**
 * What became of the person's unsaved decisions while this tab was away, said in this tab until the person dismisses
 * it: taken up by another tab of theirs (this one was discarded by the browser, closed or not loaded yet), or let go
 * because their import was removed. Kept in this browser beside the kept rows, one record per member
 * and tab, so it is said when that tab loads again and to nobody else.
 *
 * **Details**
 *
 * The one thing not to break: a record is written for the tab it is about, under the member whose rows they were, and
 * read only by that tab while that member is signed in on it. A tab that never comes back never reads its record, so
 * they are bounded: whenever one is written, the member's records older than 30 days go, and all but the newest 20; one
 * record names at most the newest 20 imports.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { sharedStorage, storageKey, storageText } from "@beep/browser/Storage"

import { apiNow } from "@inventory/client/Api.runtime"
import { thisTab } from "@inventory/client/Tab.atoms"
import { progressStorage } from "@inventory/review/SavedProgress/ProgressWrites.browser"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { MemberRef } from "../Draft/values/MemberRef.value.ts"
import type { Named } from "../Draft/values/Named.value.ts"
import { noticesOf } from "./Notices.atoms.ts"
import { keptFor } from "./Notices.data.ts"
import { keyOf, newest, withNotice } from "./Notices.rules.ts"
import { Notice } from "./values/Notice.value.ts"
import { NoticesKept } from "./values/NoticesKept.value.ts"

/**
 * Records of tabs that did not come back: the member's older than 30 days before `now` go, and all but the newest 20.
 * `now` is read where the notice is stamped, from the same clock.
 */
const bounding: {
  (bound: { readonly of: MemberRef; readonly now: DateTime.Utc }): (storage: Storage) => void
  (storage: Storage, bound: { readonly of: MemberRef; readonly now: DateTime.Utc }): void
} = dual(2, (storage: Storage, bound: { readonly of: MemberRef; readonly now: DateTime.Utc }): void => {
  const { now, of } = bound
  const prefix = progressKey({ organizationId: of.organizationId, memberId: of.id, screen: "notices:" })
  const records = Iterable.filterMap(
    Iterable.takeWhile(Iterable.range(0), (index) => index < storage.length),
    Filter.fromPredicateOption((index) =>
      storageKey(index)(storage).pipe(
        O.filter(Str.startsWith(prefix)),
        O.map((key) => ({
          key,
          at: storageText(key)(storage).pipe(NoticesKept.FromJson.readStored, newest)
        }))
      )
    )
  )
  const newestFirst = A.sort(
    records,
    Order.mapInput(Order.flip(DateTime.Order), (record: { readonly at: DateTime.Utc }) => record.at)
  )
  const oldest = DateTime.subtractDuration(now, keptFor.age)
  A.forEach(newestFirst, (record, n) => {
    if (n >= keptFor.tabs || DateTime.isLessThan(record.at, oldest)) storage.removeItem(record.key)
  })
})

const noticeStorage = progressStorage(sharedStorage)

/**
 * Leaves a notice for one tab of a member's: this tab says it at once, another when it loads again. Another tab's is
 * written to the browser's storage now, inside the claim that took its rows, so the tab finds it once it has its id.
 * `now` is the time the notice was stamped with, which the records kept are bounded from.
 */
const leave = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: MemberRef
  readonly tab: string
  readonly notice: Notice
  readonly now: DateTime.Utc
}): void => {
  const { notice, now, of, registry, tab } = input
  const key = keyOf(of, tab)
  const here = O.exists(registry.get(thisTab), (own) => own === tab)
  if (here) registry.set(noticesOf(key), withNotice(registry.get(noticesOf(key)), notice))
  // Storage refused (full, or turned off): the decisions are with the tab that took them up, and only this is not said.
  noticeStorage.attempt((storage) => {
    if (!here) {
      const text = pipe(
        storageText(key)(storage),
        NoticesKept.FromJson.readStored,
        withNotice(notice),
        NoticesKept.FromJson.encodeOption
      )
      O.map(text, (kept) => storage.setItem(key, kept))
    }
    bounding(storage, { of, now })
  })
}

/** The import a notice is about: its id, and its file's name where it was kept with the rows. */
interface Of {
  readonly id: string
  readonly fileName: O.Option<string>
}

/**
 * For a tab another one took the rows of: said there, by import and row, when that tab loads again.
 *
 * @category programs
 */
export const leaveTakenUp = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: MemberRef
  readonly tab: string
  readonly from: Of
  readonly rows: ReadonlyArray<string>
  /** True for rows that were only to be named. */
  readonly named: boolean
}): void => {
  const { from, named, of, registry, rows, tab } = input
  if (!A.isReadonlyArrayNonEmpty(rows)) return
  // On the clock of the API's runtime: the wall clock on the page, the test's clock in a test that gives it one.
  const now = apiNow(registry)
  leave({
    registry,
    of,
    tab,
    now,
    notice: Notice.cases.TakenUp.make({
      importId: from.id,
      fileName: from.fileName,
      rows,
      named,
      at: now
    })
  })
}

/**
 * For this tab, whose rows of an import removed meanwhile were let go: named here, decision by decision.
 *
 * @category programs
 */
export const leaveRemoved = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: MemberRef
  readonly tab: string
  readonly from: Of
  readonly named: Named
}): void => {
  const { from, named, of, registry, tab } = input
  if (R.isEmptyReadonlyRecord(named.rows)) return
  const now = apiNow(registry)
  leave({
    registry,
    of,
    tab,
    now,
    notice: Notice.cases.Removed.make(
      Struct.assign(
        Struct.assign(
          {
            importId: from.id,
            fileName: from.fileName
          },
          named
        ),
        {
          theirs: named.theirs,
          at: now
        }
      )
    )
  })
}
