/**
 * What became of the person's unsaved decisions while this tab was away, said in this tab until the person dismisses
 * it: taken up by another tab of theirs (this one was discarded by the browser, closed or not loaded yet), or let go
 * because their import was removed. Kept in this browser beside the kept rows (`Draft.atoms.ts`), one record per member
 * and tab, so it is said when that tab loads again and to nobody else.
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
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { apiNow } from "@inventory/client/Api"
import { member } from "@inventory/client/MemberAtoms"
import { storageKey, storageText } from "@inventory/client/Storage"
import { sharedStorage } from "@inventory/client/Storage"
import { thisTab } from "@inventory/client/TabAtoms"
import { kept } from "@inventory/review/Kept"
import { progressKey } from "@inventory/review/SavedProgress"

import type { Named } from "./Draft.state.ts"
import { eachOnce } from "./internal/draftNaming.ts"
import { Notice, NoticesKept, namedIn, noticesFromText, noticesText } from "./internal/notices.ts"

/** The member a record is kept for. */
interface Member {
  readonly organizationId: string
  readonly id: string
}

/** How long a record is kept for a tab that does not come back, and for how many tabs of one member at most. */
const keptFor = { days: 30, tabs: 20, imports: 20 } as const

const keyOf: {
  (tab: string): (of: Member) => string
  (of: Member, tab: string): string
} = dual(2, (of: Member, tab: string): string =>
  progressKey({ organizationId: of.organizationId, memberId: of.id, screen: `notices:${tab}` })
)

const noticesAt = Atom.family((key: string) =>
  kept({ key, schema: NoticesKept, defaultValue: (): NoticesKept => O.none() })
)

const listOf = (stored: NoticesKept): ReadonlyArray<Notice> => O.match(stored, { onNone: A.empty, onSome: identity })

/** True for a notice of rows that were only to be named. */
const isNamed = (one: Notice): boolean => Notice.guards.TakenUp(one) && O.contains(one.named, true)

/** True for two notices about the same import that say the same thing happened to it. */
const sameNotice: {
  (other: Notice): (one: Notice) => boolean
  (one: Notice, other: Notice): boolean
} = dual(
  2,
  (one: Notice, other: Notice): boolean =>
    one.importId === other.importId &&
    Notice.guards.TakenUp(one) === Notice.guards.TakenUp(other) &&
    isNamed(one) === isNamed(other)
)

/** Two notices of the same thing as one: the rows of both, and the file's name where either knows it. */
const together: {
  (now: Notice): (before: Notice) => Notice
  (before: Notice, now: Notice): Notice
} = dual(2, (before: Notice, now: Notice): Notice => {
  const fileName = O.orElse(now.fileName, () => before.fileName)
  if (Notice.guards.TakenUp(before) && Notice.guards.TakenUp(now)) {
    return { ...now, fileName, rows: A.dedupe([...before.rows, ...now.rows]) }
  }
  if (Notice.guards.Removed(before) && Notice.guards.Removed(now)) {
    const named = eachOnce([namedIn(before), namedIn(now)])
    return { ...now, fileName, ...named, theirs: O.some(named.theirs) }
  }
  return now
})

/** The notices with one more: together with the one that says the same of the same import, the newest ones kept. */
const withNotice: {
  (notice: Notice): (stored: NoticesKept) => NoticesKept
  (stored: NoticesKept, notice: Notice): NoticesKept
} = dual(2, (stored: NoticesKept, notice: Notice): NoticesKept => {
  const before = listOf(stored)
  const now = O.match(
    A.findFirst(before, (one) => sameNotice(one, notice)),
    { onNone: () => notice, onSome: (one) => together(one, notice) }
  )
  return O.some(A.takeRight([...A.filter(before, (one) => !sameNotice(one, notice)), now], keptFor.imports))
})

/** When the newest notice of a record was left, in milliseconds. */
const newest = (stored: NoticesKept): number => A.reduce(listOf(stored), 0, (latest, one) => Math.max(latest, one.at))

/**
 * Records of tabs that did not come back: the member's older than 30 days before `now` go, and all but the newest 20.
 * `now` is read where the notice is stamped, from the same clock.
 */
const bounding: {
  (bound: { readonly of: Member; readonly now: DateTime.Utc }): (storage: Storage) => void
  (storage: Storage, bound: { readonly of: Member; readonly now: DateTime.Utc }): void
} = dual(2, (storage: Storage, bound: { readonly of: Member; readonly now: DateTime.Utc }): void => {
  const { now, of } = bound
  const prefix = progressKey({ organizationId: of.organizationId, memberId: of.id, screen: "notices:" })
  const records: Array<{ readonly key: string; readonly at: number }> = []
  for (let index = 0; index < storage.length; index += 1) {
    const key = storageKey(index)(storage)
    if (O.isNone(key) || !Str.startsWith(prefix)(key.value)) continue
    records.push({ key: key.value, at: storageText(key.value)(storage).pipe(noticesFromText, newest) })
  }
  const newestFirst = A.sort(
    records,
    Order.mapInput(Order.flip(Order.Number), (record: { readonly at: number }) => record.at)
  )
  const oldest = DateTime.toEpochMillis(DateTime.subtract(now, { days: keptFor.days }))
  A.forEach(newestFirst, (record, n) => {
    if (n >= keptFor.tabs || record.at < oldest) storage.removeItem(record.key)
  })
})

/**
 * Leaves a notice for one tab of a member's: this tab says it at once, another when it loads again. Another tab's is
 * written to the browser's storage now, inside the claim that took its rows, so the tab finds it once it has its id.
 * `now` is the time the notice was stamped with, which the records kept are bounded from.
 */
const leave = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: Member
  readonly tab: string
  readonly notice: Notice
  readonly now: DateTime.Utc
}): void => {
  const { notice, now, of, registry, tab } = input
  const key = keyOf(of, tab)
  const here = O.exists(registry.get(thisTab), (own) => own === tab)
  if (here) registry.set(noticesAt(key), withNotice(registry.get(noticesAt(key)), notice))
  // Storage refused (full, or turned off): the decisions are with the tab that took them up, and only this is not said.
  sharedStorage.attempt((storage) => {
    if (!here) {
      const text = pipe(storageText(key)(storage), noticesFromText, withNotice(notice), noticesText)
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

/** For a tab another one took the rows of: said there, by import and row, when that tab loads again. */
export const leaveTakenUp = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: Member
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
  const at = DateTime.toEpochMillis(now)
  leave({
    registry,
    of,
    tab,
    now,
    notice: Notice.cases.TakenUp.make({
      importId: from.id,
      fileName: from.fileName,
      rows,
      named: O.liftPredicate((named: boolean) => named)(named),
      at
    })
  })
}

/** For this tab, whose rows of an import removed meanwhile were let go: named here, decision by decision. */
export const leaveRemoved = (input: {
  readonly registry: AtomRegistry.AtomRegistry
  readonly of: Member
  readonly tab: string
  readonly from: Of
  readonly named: Named
}): void => {
  const { from, named, of, registry, tab } = input
  if (R.isEmptyReadonlyRecord(named.rows)) return
  const now = apiNow(registry)
  const at = DateTime.toEpochMillis(now)
  leave({
    registry,
    of,
    tab,
    now,
    notice: Notice.cases.Removed.make({
      importId: from.id,
      fileName: from.fileName,
      ...named,
      theirs: O.some(named.theirs),
      at
    })
  })
}

/** Where this tab's notices for the member signed in are kept; none while nobody is, or before its id is its own. */
const noticesHere = Atom.readable((get): O.Option<string> =>
  O.map(O.all({ of: get(member), tab: get(thisTab) }), ({ of, tab }) => keyOf(of, tab))
)

/** What this tab says to the member signed in, until they dismiss it. */
export const notices = Atom.readable((get): ReadonlyArray<Notice> =>
  O.match(get(noticesHere), { onNone: (): ReadonlyArray<Notice> => [], onSome: (key) => listOf(get(noticesAt(key))) })
)

/** The person dismissed one: it goes. */
export const dismissNotice = Atom.writable(
  (): void => undefined,
  (ctx, notice: Notice) => {
    O.map(ctx.get(noticesHere), (key) => {
      const left = A.filter(listOf(ctx.get(noticesAt(key))), (one) => !sameNotice(one, notice))
      ctx.set(noticesAt(key), A.isReadonlyArrayNonEmpty(left) ? O.some(left) : O.none())
    })
  }
)
