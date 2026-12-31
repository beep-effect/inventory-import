/**
 * The inventory feed from end to end in a real browser: an offline review compared with a copy of the stored
 * inventory, while the relay is held back, broken, and its services lose what they held. All of it is local and
 * synthetic.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { prepareCases, removedWhileHeld, sessionEnded, stopsAlone, twoOrganizations } from "./ComparisonAccess.task.ts"
import { comparisonCases, faultCases } from "./ComparisonDrills.task.ts"
import { connected } from "./ComparisonScreens.task.ts"
import { comparisonStand, feedForJourney } from "./ComparisonStand.task.ts"
import { publishEvidence } from "./Evidence.task.ts"
import { offlineProfile } from "./OfflineBrowser.task.ts"
import { beginRehearsal, rehearsalFailures } from "./OfflineRehearsal.task.ts"
import { signIn } from "./OfflineScreens.task.ts"

const name = "inventory-comparison-feed"

const play = Effect.gen(function* () {
  const begun = yield* Clock.currentTimeMillis
  const app = yield* App
  const { executablePath, folder, mark } = yield* beginRehearsal(name)
  yield* feedForJourney()
  yield* mark("The inventory feed is up")
  const stand = yield* comparisonStand()
  yield* mark("The site offers the feed")
  const { origin } = stand
  const clean = app.file("public/samples/items_clean.csv")
  const run = { origin, folder, mark, clean, renamed: clean }
  const freshProfile = offlineProfile({ origin, executablePath, feed: true, unshared: true })

  const manager = yield* freshProfile
  const administrator = yield* connected(run)(manager)
  const admin = administrator.page
  yield* signIn(run)({ page: admin, member: "Dana Whitfield" })
  yield* prepareCases(run)(admin)
  const reader = yield* freshProfile
  const review = yield* comparisonCases({ run, stand, admin })(reader)
  const faults = yield* faultCases({ run, stand, admin })({
    reader,
    session: review.page,
    before: review.before,
    verified: review.verified
  })
  const member = yield* freshProfile
  const removed = yield* removedWhileHeld({ run, stand, admin })(member)
  const owner = yield* freshProfile
  const marks = yield* twoOrganizations({ run, stand, admin })({ cost: "19.15", owner })
  const alone = stopsAlone({ run, stand, admin })
  yield* alone({ fault: "Unreadable", marks, costs: { before: "19.15", here: "22.15", there: "23.25" } })
  yield* alone({ fault: "Gap", marks, costs: { before: "22.15", here: "24.35", there: "25.45" } })
  const outboxAtEnd = yield* stand.outbox
  const ended = yield* sessionEnded({ run, stand, admin })({
    mark: marks.here,
    cost: { own: "24.35", other: "25.45" }
  })

  const seconds = Math.round(((yield* Clock.currentTimeMillis) - begun) / 1000)
  const { figures } = review
  const record = {
    verdict: "PASS",
    chromium: administrator.version,
    seconds,
    ...figures,
    outboxAtEnd,
    faults,
    removed,
    ended,
    injected: [
      "The relay was ended once after PostgreSQL had committed and before D1 was told.",
      "One row of the copy was given an older cost by hand, in PostgreSQL.",
      "The change log was given a new source by hand, in the local D1 file.",
      "The pass after the crash was handed the change once more by the drill. The relay itself starts after it.",
      "One entry of the change log was spoiled and one removed by hand, in the local D1 file, and each was put back.",
      "Every session was ended a moment after it began by hand, in the local D1 file."
    ]
  }
  const report = A.join(
    [
      `Inventory feed in Chromium ${record.chromium}, ${seconds} seconds.`,
      "Control: Ready 24, Already there 1, no row waiting for the inventory check.",
      "Relay held back: Ready 24, Already there 1, SHH-9574 waiting and the verified time unchanged.",
      `Relayed: Ready 23, Needs a decision 1, Already there 1. The row read: ${figures.row}`,
      "A crash before the acknowledgment, a cost stored while Electric was down, one stored while its slot was gone, a missed update and a replaced log each ended verified, with the unsent quantity 3846 kept.",
      "The change handed to the relay again after the crash wrote nothing.",
      `Reads from the start: ${faults.restarted.fresh} after the restart, ${faults.slotLost.fresh} after the lost slot. Refused places: ${faults.restarted.refetch} and ${faults.slotLost.refetch}.`,
      `The wrong digest was read again ${faults.answers.fresh} times and a gone Shape refused ${faults.answers.refetch} times.`,
      `A removed member's held read answered ${removed.status}. A session that had ended was answered ${ended.status}.`,
      "Two organizations each read their own SHH-9574. A change that was unreadable, and one that was gone, each stopped its own organization alone.",
      `First sync ${figures.firstSyncMs} ms. Relay passes ${figures.relayMs.first} and ${figures.relayMs.second} ms.`,
      `Change log entries: ${figures.outbox.afterImport} after an import, ${figures.outbox.afterRelay} after its relay, ${outboxAtEnd} at the end.`
    ],
    "\n"
  )
  yield* publishEvidence({ folder, json: Formatter.formatJson(record, { space: 2 }), report })
  yield* Console.log("PASS  " + report)
})

/**
 * Play the inventory feed's journey on services and a site of its own, and remove them.
 *
 * @category commands
 */
export const inventoryComparisonFeedCommand = Command.make(name, {}, () =>
  play.pipe(Effect.scoped, Effect.catchTags(rehearsalFailures(name)))
).pipe(
  Command.withDescription("Compare an offline review with a synced copy of the inventory, and break the feed"),
  example({
    words: "",
    does: "Starts this checkout's feed, plays the review and every fault in fresh Chromium profiles, and removes the feed"
  })
)
