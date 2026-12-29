/**
 * What the page says of a press on Import made before it was loaded again. The one thing not to break: a press is said
 * lost only on an answer asked for after the request can no longer be on its way, and nothing is claimed of a press the
 * app cannot tell about.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { ReviewNotice } from "@inventory/catalog-contract/Import/ReviewNotice.catalog"
import { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { progressKey } from "@inventory/review/SavedProgress/SavedProgress.rules"

import type { MemberRef } from "../Draft/values/MemberRef.value.ts"
import { PressFound } from "./values/PressFound.value.ts"

/**
 * Where a tab keeps the id of the member's last press on one import, until that press is answered.
 *
 * @category getters
 */
export const pressKey = (of: { readonly actor: MemberRef; readonly id: ImportId }): string =>
  progressKey({ organizationId: of.actor.organizationId, memberId: of.actor.id, screen: `import:${of.id}:press` })

/**
 * What is found of the press now: `before` where the server did not answer. `late` says the answer was asked for after
 * the request of the page that left can no longer arrive; `open` that the page holds the import, and it is still open.
 *
 * @category getters
 */
export const pressFoundOf = (input: {
  readonly before: PressFound
  readonly standing: O.Option<PressStanding>
  readonly late: boolean
  readonly open: boolean
}): PressFound =>
  O.match(input.standing, {
    onNone: () => input.before,
    onSome: PressStanding.match({
      Recorded: () => PressFound.Enum.Arrived,
      // The model may have refused it: an import still open this long after is not said to be on its way.
      Sent: () => (input.late && input.open ? PressFound.Enum.Unknown : PressFound.Enum.Arrived),
      NotReceived: () => (input.late ? PressFound.Enum.Lost : input.before)
    })
  })

/**
 * The words for what was found of the press.
 *
 * @category formatting
 */
export const pressNotice: (found: PressFound) => ReviewNotice = PressFound.match({
  Checking: () => ReviewNotice.cases.PressChecking.make({}),
  Arrived: () => ReviewNotice.cases.PressArrived.make({}),
  Lost: () => ReviewNotice.cases.PressLost.make({}),
  Unknown: () => ReviewNotice.cases.PressUnknown.make({})
})
