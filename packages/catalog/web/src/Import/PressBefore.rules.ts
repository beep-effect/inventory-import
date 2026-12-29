/**
 * What the page says of a press on Import made before it was loaded again. The one thing not to break: a press the
 * server has no record of may still be on its way or being prepared, however long ago it was made, so what is said of it
 * stays true if it is imported after all.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"

import { ReviewNotice } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { PressFound } from "./values/PressFound.value.ts"

/**
 * Where a tab keeps the member's last press on one import, until it is known what became of it.
 *
 * @category getters
 */
export const pressKey = (of: { readonly actor: MemberRef; readonly id: ImportId }): string =>
  progressKey({ organizationId: of.actor.organizationId, memberId: of.actor.id, screen: `import:${of.id}:press` })

/** How long after a press a page that is loaded again was loaded just after it. */
const justAfter = Duration.minutes(1)

/**
 * What is said of the press before the server has answered: that it was made just before the page was loaded only where
 * it was.
 *
 * @category getters
 */
export const firstFoundOf = (input: { readonly at: DateTime.Utc; readonly loaded: DateTime.Utc }): PressFound =>
  input.at.pipe(DateTime.distance(input.loaded), Duration.isLessThanOrEqualTo(justAfter))
    ? PressFound.Enum.Checking
    : PressFound.Enum.CheckingLater

/** How often the press is asked about while its request may still be on its way. */
const askedEvery = Duration.seconds(2)

/** How often after that. */
const askedLaterEvery = Duration.seconds(30)

/**
 * How long after the page was loaded a press the server has no record of is not told of yet: a browser keeps a request
 * that outlives its page for about half a minute. A press can still be recorded after that.
 */
const mayArriveFor = Duration.seconds(35)

/**
 * Whether the press was asked about after the request of the page that left is most likely over.
 *
 * @category predicates
 */
export const isLate = (input: { readonly loaded: DateTime.Utc; readonly asked: DateTime.Utc }): boolean =>
  input.loaded.pipe(DateTime.distance(input.asked), Duration.isGreaterThanOrEqualTo(mayArriveFor))

/** How long one asking goes on. A press recorded after that shows through the ordinary reads of the import. */
const askedFor = Duration.minutes(10)

/**
 * How much later than planned a wait can end on a computer that stayed awake: a browser holds the timers of a tab out of
 * sight for up to a minute each, and a question may take half a minute.
 */
const heldFor = Duration.minutes(3)

/** One asking: when it began, and the time now. */
type Asking = { readonly began: DateTime.Utc; readonly now: DateTime.Utc }

/**
 * The asking after a wait that was due to end then. It begins anew where the wait ended much later, because the computer
 * slept or the browser froze the tab: nothing was asked in that time.
 *
 * @category getters
 */
export const askingAfter = (input: Asking & { readonly due: DateTime.Utc }): Asking => {
  const slept = input.due.pipe(DateTime.distance(input.now), Duration.isGreaterThan(heldFor))
  return { began: slept ? input.now : input.began, now: input.now }
}

/**
 * Whether an asking still goes on.
 *
 * @category predicates
 */
export const isStillAsked = (asking: Asking): boolean =>
  asking.began.pipe(DateTime.distance(asking.now), Duration.isLessThan(askedFor))

/**
 * What is said as a page starts to ask again about a press it had not found out about.
 *
 * @category getters
 */
export const foundAsAskingBegins = (before: PressFound): PressFound =>
  PressFound.is.NotFoundOut(before) ? PressFound.Enum.CheckingLater : before

/**
 * What is said once the page has stopped asking: never that it is checking, nor that an outcome is on its way. `open`
 * says that the import on screen is read and open.
 *
 * @category getters
 */
export const foundAsAskingEnds = (input: { readonly before: PressFound; readonly open: boolean }): PressFound =>
  PressFound.match(input.before, {
    Checking: () => PressFound.Enum.NotFoundOut,
    CheckingLater: () => PressFound.Enum.NotFoundOut,
    Arrived: () => (input.open ? PressFound.Enum.Unknown : PressFound.Enum.NotFoundOut),
    Lost: () => PressFound.Enum.Lost,
    Unknown: () => PressFound.Enum.Unknown,
    NotFoundOut: () => PressFound.Enum.NotFoundOut
  })

/**
 * How long to wait before the press is asked about again. One the server has no record of is asked about often until it
 * is told of, which waits for the import to be read. Seldom from the first failure of that read: the server is in
 * trouble then, and each answer about the press has the failed read made again.
 *
 * @category getters
 */
export const askedAgainIn = (input: {
  readonly standing: O.Option<PressStanding>
  readonly late: boolean
  readonly failed: boolean
  readonly found: O.Option<PressFound>
}): Duration.Duration => {
  const told = O.exists(input.found, PressFound.is.Lost)
  const soon = !input.late || (!told && O.exists(input.standing, PressStanding.is.NotReceived))
  return soon && !input.failed ? askedEvery : askedLaterEvery
}

/**
 * Whether the import is to be read again for what the server says of the press: the one on screen was read before that,
 * and only a read made after it says what came of the press. Once for each answer that differs from the last.
 *
 * @category predicates
 */
export const isReadFor = (input: {
  readonly standing: PressStanding
  readonly late: boolean
  readonly open: boolean
  readonly since: boolean
}): boolean => input.open && !input.since && (input.late || !PressStanding.is.NotReceived(input.standing))

/**
 * What is found of the press now: `before` where the server did not answer. `late` says the answer was asked for after
 * the request of the page that left is most likely over; `open` that the import on screen is read and open; `since`
 * that it was read after the server first gave this answer. An import is called open only where all three hold.
 *
 * @category getters
 */
export const pressFoundOf = (input: {
  readonly standing: O.Option<PressStanding>
  readonly late: boolean
  readonly open: boolean
  readonly since: boolean
  readonly before: PressFound
}): PressFound => {
  const stillOpen = input.late && input.open && input.since
  return O.match(input.standing, {
    onNone: () => input.before,
    onSome: PressStanding.match({
      Recorded: () => PressFound.Enum.Arrived,
      // The model may have refused it: an import still open this long after is not said to be on its way, and that stays
      // said while the import is being read again.
      Sent: () =>
        stillOpen || PressFound.is.Unknown(input.before) ? PressFound.Enum.Unknown : PressFound.Enum.Arrived,
      NotReceived: () => (stillOpen ? PressFound.Enum.Lost : input.before)
    })
  })
}

/**
 * The words for what was found of the press.
 *
 * @category formatting
 */
export const pressNotice: (found: PressFound) => ReviewNotice = PressFound.match({
  Checking: () => ReviewNotice.cases.PressChecking.make({}),
  CheckingLater: () => ReviewNotice.cases.PressCheckingLater.make({}),
  Arrived: () => ReviewNotice.cases.PressArrived.make({}),
  Lost: () => ReviewNotice.cases.PressLost.make({}),
  Unknown: () => ReviewNotice.cases.PressUnknown.make({}),
  NotFoundOut: () => ReviewNotice.cases.PressNotFoundOut.make({})
})
