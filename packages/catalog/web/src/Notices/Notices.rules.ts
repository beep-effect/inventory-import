/**
 * What a tab has to say of the person's unsaved decisions, worked out without asking anything: where a tab's notices
 * are kept, two notices of the same thing told as one, and a notice in words. The one thing not to break: every row is
 * named, with the decision where it was let go and not only moved.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import { eachOnce } from "../Draft/DraftNaming.rules.ts"
import { namedSentence, rowsSentence } from "../Draft/LeftOver.rules.ts"
import { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { Named } from "../Draft/values/Named.value.ts"
import { keptFor } from "./Notices.data.ts"
import { Notice } from "./values/Notice.value.ts"
import type { NoticesKept } from "./values/NoticesKept.value.ts"

/**
 * Where one tab's notices for a member are kept in this browser.
 *
 * @category getters
 */
export const keyOf: {
  /**
   * Data-last. Keeping tab names with separators distinct.
   *
   * **Example** (Keeping tab names with separators distinct)
   *
   * ```ts
   * import { keyOf } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   *
   * const member = MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") })
   *
   * keyOf("tab:2")(member) // => "progress:v1:org_prairie:mem_dana:notices%3Atab%3A2"
   * ```
   */
  (tab: string): (of: MemberRef) => string
  /**
   * Data-first. Keeping notices for the current tab.
   *
   * **Example** (Keeping notices for the current tab)
   *
   * ```ts
   * import { keyOf } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { MemberRef } from "@inventory/catalog-web/Draft/values/MemberRef.value"
   * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
   *
   * const member = MemberRef.make({ organizationId: OrganizationId.make("org_prairie"), id: MemberId.make("mem_dana") })
   *
   * keyOf(member, "first") // => "progress:v1:org_prairie:mem_dana:notices%3Afirst"
   * ```
   */
  (of: MemberRef, tab: string): string
} = dual(2, (of: MemberRef, tab: string): string =>
  progressKey({ organizationId: of.organizationId, memberId: of.id, screen: `notices:${tab}` })
)

/**
 * The notices a record holds: none where it holds none.
 *
 * @category getters
 */
export const listOf = (stored: NoticesKept): ReadonlyArray<Notice> =>
  O.match(stored, { onNone: A.empty, onSome: identity })

/** True for a notice of rows that were only to be named. */
const isNamed = (one: Notice): boolean => Notice.guards.TakenUp(one) && one.named

/**
 * True for two notices about the same import that say the same thing happened to it.
 *
 * @category predicates
 */
export const sameNotice: {
  /**
   * Data-last. Separating rows merely named from rows taken up.
   *
   * **Example** (Separating rows merely named from rows taken up)
   *
   * ```ts
   * import { sameNotice } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const first = Notice.cases.TakenUp.make({ importId: "imp-1", fileName: O.none(), rows: ["row-1"], at: DateTime.makeUnsafe(0) })
   *
   * const named = Notice.cases.TakenUp.make({ ...first, named: true })
   * sameNotice(named)(first) // => false
   * ```
   */
  (other: Notice): (one: Notice) => boolean
  /**
   * Data-first. Recognizing more rows taken up by the same tab notice.
   *
   * **Example** (Recognizing more rows taken up by the same tab notice)
   *
   * ```ts
   * import { sameNotice } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const first = Notice.cases.TakenUp.make({ importId: "imp-1", fileName: O.none(), rows: ["row-1"], at: DateTime.makeUnsafe(0) })
   *
   * const next = Notice.cases.TakenUp.make({ ...first, rows: ["row-2"] })
   * sameNotice(first, next) // => true
   * ```
   */
  (one: Notice, other: Notice): boolean
} = dual(
  2,
  (one: Notice, other: Notice): boolean =>
    one.importId === other.importId &&
    Notice.guards.TakenUp(one) === Notice.guards.TakenUp(other) &&
    isNamed(one) === isNamed(other)
)

/**
 * A removed import's complete naming, supplying older missing comparisons through the Named maker.
 *
 * @category predicates
 */
export const namedIn = ({ beside, rows, theirs }: Notice.Removed): Named => Named.make({ rows, beside, theirs })

/** Two notices of the same thing as one: the rows of both, and the file's name where either knows it. */
const together: {
  (now: Notice): (before: Notice) => Notice
  (before: Notice, now: Notice): Notice
} = dual(2, (before: Notice, now: Notice): Notice => {
  const fileName = O.orElse(now.fileName, () => before.fileName)
  if (Notice.guards.TakenUp(before) && Notice.guards.TakenUp(now)) {
    return Notice.cases.TakenUp.make({ ...now, fileName, rows: A.dedupe([...before.rows, ...now.rows]) })
  }
  if (Notice.guards.Removed(before) && Notice.guards.Removed(now)) {
    const named = eachOnce([namedIn(before), namedIn(now)])
    return Notice.cases.Removed.make(
      Struct.assign(Struct.assign({ ...now, fileName }, named), { theirs: named.theirs })
    )
  }
  return now
})

/**
 * The notices with one more: together with the one that says the same of the same import, the newest ones kept.
 *
 * @category combinators
 */
export const withNotice: {
  /**
   * Data-last. Combining rows taken up for the same import.
   *
   * **Example** (Combining rows taken up for the same import)
   *
   * ```ts
   * import { withNotice, listOf } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const first = Notice.cases.TakenUp.make({ importId: "imp-1", fileName: O.none(), rows: ["row-1"], at: DateTime.makeUnsafe(0) })
   *
   * const next = Notice.cases.TakenUp.make({ ...first, rows: ["row-2"] })
   * const updated = withNotice(next)(O.some([first]))
   * const notices = listOf(updated)
   * notices[0]?.rows // => ["row-1", "row-2"]
   * ```
   */
  (notice: Notice): (stored: NoticesKept) => NoticesKept
  /**
   * Data-first. Starting a notice history.
   *
   * **Example** (Starting a notice history)
   *
   * ```ts
   * import { withNotice, listOf } from "@inventory/catalog-web/Notices/Notices.rules"
   * import { Notice } from "@inventory/catalog-web/Notices/values/Notice.value"
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   *
   * const first = Notice.cases.TakenUp.make({ importId: "imp-1", fileName: O.none(), rows: ["row-1"], at: DateTime.makeUnsafe(0) })
   *
   * const noticed = withNotice(O.none(), first)
   * listOf(noticed).length // => 1
   * ```
   */
  (stored: NoticesKept, notice: Notice): NoticesKept
} = dual(2, (stored: NoticesKept, notice: Notice): NoticesKept => {
  const before = listOf(stored)
  const now = O.match(
    A.findFirst(before, (one) => sameNotice(one, notice)),
    { onNone: () => notice, onSome: (one) => together(one, notice) }
  )
  return O.some(A.takeRight([...A.filter(before, (one) => !sameNotice(one, notice)), now], keptFor.imports))
})

const epoch = DateTime.makeUnsafe(0)

/**
 * The newest notice's time, with the epoch as the floor for older or empty records.
 *
 * @category getters
 */
export const newest = (stored: NoticesKept): DateTime.Utc =>
  stored.pipe(
    listOf,
    A.reduce(epoch, (latest, one) => DateTime.max(latest, one.at))
  )

/**
 * A notice in words: what happened, and to which rows of which import.
 *
 * **Details**
 *
 * When another tab takes over two pending row decisions, the notice names both rows and their file and tells the person which tab holds the decisions.
 *
 * @category formatting
 */
export const noticeSentence = (notice: Notice): { readonly title: string; readonly text: string } =>
  Notice.match(notice, {
    TakenUp: ({ fileName, named, rows }) => {
      const one = rows.length === 1
      const what = named
        ? `your ${one ? "decision was" : "decisions were"} not part of the import that was confirmed, and another tab of yours names ${one ? "it" : "them"} now`
        : `another tab of yours has your ${one ? "decision" : "decisions"} now, and this tab no longer does`
      return {
        title: `Your ${one ? "decision was" : "decisions were"} taken up by another tab`,
        text: `${rowsSentence(rows)} of ${O.match(fileName, { onNone: () => "an import", onSome: (name) => name })}: ${what}.`
      }
    },
    Removed: (gone) => ({
      title: `${O.match(gone.fileName, { onNone: () => "An import", onSome: (name) => name })} was removed`,
      text: `Your decisions on it that were not saved went with it. ${namedSentence(namedIn(gone))}.`
    })
  })
