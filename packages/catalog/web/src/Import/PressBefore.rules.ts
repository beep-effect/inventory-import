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

/** What one question about the press found: the server's answer where there was one, and the page as it stood then. */
type Heard = {
  readonly standing: O.Option<PressStanding>
  readonly late: boolean
  readonly open: boolean
}

/**
 * How long to wait before the press is asked about again. One the server has no record of is asked about often until
 * the import is on screen, so that it is told of as soon as the import is.
 *
 * @category getters
 */
export const askedAgainIn = ({ standing, late, open }: Heard): Duration.Duration => {
  const untold = !open && O.exists(standing, PressStanding.is.NotReceived)
  return late && !untold ? askedLaterEvery : askedEvery
}

const foundSent = PressFound.pick(["Arrived", "Unknown"]).is

/**
 * What is found of the press now: `before` where the server did not answer. `late` says the answer was asked for after
 * the request of the page that left is most likely over; `open` that the page has read the import, and it is still open.
 * Neither an unknown press nor an open import is told of over an import that is not on screen yet.
 *
 * @category getters
 */
export const pressFoundOf = (input: Heard & { readonly before: PressFound }): PressFound =>
  O.match(input.standing, {
    onNone: () => input.before,
    onSome: PressStanding.match({
      Recorded: () => PressFound.Enum.Arrived,
      // The model may have refused it: an import read again after the press was found, and still open this long after,
      // is not said to be on its way.
      Sent: () =>
        input.late && input.open && foundSent(input.before) ? PressFound.Enum.Unknown : PressFound.Enum.Arrived,
      NotReceived: () => (input.late && input.open ? PressFound.Enum.Lost : input.before)
    })
  })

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
  Unknown: () => ReviewNotice.cases.PressUnknown.make({})
})
