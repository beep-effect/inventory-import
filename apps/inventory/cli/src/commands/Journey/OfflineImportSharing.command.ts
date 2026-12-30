/**
 * A shared offline draft from end to end in real browsers: two members of one organization and one of another, every
 * request lost or late, access that changes, and a Confirm by the member and by a colleague. All of it is local and
 * synthetic, and the setting that offers sharing is on for this journey's own site alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Formatter from "effect/Formatter"
import * as Num from "effect/Number"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { publishEvidence } from "./Evidence.task.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { offlineApp } from "./OfflineApp.task.ts"
import { offlineProfile } from "./OfflineBrowser.task.ts"
import { builtOffline } from "./OfflineBuild.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { beginRehearsal, rehearsalFailures } from "./OfflineRehearsal.task.ts"
import { ownership } from "./SharingAccess.task.ts"
import { blockedImport } from "./SharingBlocked.task.ts"
import { colleagueConfirms, ownConfirm } from "./SharingConfirm.task.ts"
import { lateArrivals } from "./SharingLate.task.ts"
import { lostReplies, whoSees } from "./SharingLost.task.ts"
import { removedImport } from "./SharingRemoved.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import { colleague, confirmCounter, people } from "./SharingScreens.task.ts"
import type { ReadStore } from "./SharingStore.task.ts"
import { decided, sharedFile } from "./SharingStore.task.ts"
import { twoTabs } from "./SharingTabs.task.ts"

const name = "offline-import-sharing"

/** This checkout's own build and site, with sharing offered whatever the environment says. */
const sharingSite = Effect.gen(function* () {
  const environment = yield* ConfigProvider.ConfigProvider
  const offering = ConfigProvider.fromUnknown({ INVENTORY_SHARING: "on" }).pipe(ConfigProvider.orElse(environment))
  const rehearsal = yield* builtOffline.pipe(JourneyFailed.mapError())
  return yield* offlineApp.pipe(
    Effect.provideContext(rehearsal),
    Effect.provideService(ConfigProvider.ConfigProvider, offering)
  )
})

const nothing = { uploads: 0, pieces: 0, imports: 0, matches: 0, edits: 0, items: 0 }

/** What the site holds of each file once every drill is over: what came late since its own drill shows here. */
const expected = {
  "lost-replies.csv": { ...nothing, imports: 1, matches: 1, edits: 1 },
  "late-begin.csv": { ...nothing, uploads: 1 },
  "late-choices.csv": { ...nothing, imports: 1, edits: 4 },
  "blocked.csv": { ...nothing, imports: 1, edits: 7 },
  "colleague-first.csv": { ...nothing, imports: 1, edits: 1 },
  "two-tabs.csv": { ...nothing, imports: 1, edits: 1 },
  "own-confirm.csv": { ...nothing, imports: 1, edits: 2, items: 24 },
  // A removal deletes the import with its history.
  "removed-online.csv": nothing,
  "ownership.csv": { ...nothing, imports: 1, edits: 4 },
  "other-account.csv": { ...nothing, imports: 1 },
  "other-organization.csv": { ...nothing, imports: 1 }
}

/** The rows whose decision is known once every drill is over. A value taken back or refused is not in force. */
const settled: ReadonlyArray<{
  readonly fileName: keyof typeof expected
  readonly row: string
  readonly quantity: string
  readonly inForce: boolean
}> = [
  { fileName: "lost-replies.csv", row: "row-2", quantity: "3846", inForce: true },
  { fileName: "late-choices.csv", row: "row-2", quantity: "3846", inForce: true },
  { fileName: "late-choices.csv", row: "row-3", quantity: "290", inForce: false },
  { fileName: "late-choices.csv", row: "row-5", quantity: "1000", inForce: true },
  { fileName: "blocked.csv", row: "row-2", quantity: "3900", inForce: false },
  { fileName: "blocked.csv", row: "row-3", quantity: "311", inForce: true },
  { fileName: "blocked.csv", row: "row-5", quantity: "1000", inForce: true },
  { fileName: "ownership.csv", row: "row-2", quantity: "3846", inForce: true },
  { fileName: "ownership.csv", row: "row-3", quantity: "290", inForce: true },
  { fileName: "ownership.csv", row: "row-4", quantity: "2400", inForce: true },
  { fileName: "ownership.csv", row: "row-5", quantity: "1000", inForce: true }
]

// One stores the item whose cost changes later. Each of the other three confirms a shared draft.
const presses = 4

const recounted = (store: ReadStore) =>
  Effect.forEach(
    R.keys(expected),
    (fileName) =>
      sharedFile(store)(fileName).pipe(
        Effect.map(
          ({ uploads, pieces, drafts, matches, edits, items }) =>
            [fileName, { uploads, pieces, imports: A.length(drafts), matches, edits, items }] as const
        )
      ),
    { concurrency: 1 }
  ).pipe(Effect.map(R.fromEntries))

const holdsSettled = (store: ReadStore) =>
  Effect.forEach(
    settled,
    ({ fileName, row, quantity, inForce }) =>
      sharedFile(store)(fileName).pipe(
        Effect.flatMap((file) =>
          ensure(`At the end ${row} of ${fileName} ${inForce ? "lacks" : "still holds"} ${quantity}.`)(
            inForce === decided({ file, row, text: `"quantityOnHand":"${quantity}"` })
          )
        )
      ),
    { concurrency: 1, discard: true }
  )

const play = Effect.gen(function* () {
  const begun = yield* Clock.currentTimeMillis
  const app = yield* App
  const { executablePath, folder, mark } = yield* beginRehearsal(name)
  const { origin, read } = yield* sharingSite
  yield* mark("The site offers sharing")
  const clean = app.file("public/samples/items_clean.csv")
  const counter = yield* confirmCounter
  const computers = yield* Ref.make(0)
  const stand: SharingStand = {
    ...counter,
    run: { origin, folder, mark, clean, renamed: clean },
    store: read,
    // A computer of its own for each profile, at an address reserved for documentation.
    profile: Ref.updateAndGet(computers, Num.increment).pipe(
      Effect.flatMap((nth) => offlineProfile({ origin, executablePath, sharing: true, address: `192.0.2.${nth}` }))
    )
  }
  const manager = yield* colleague(stand)(people.dana)
  const dana = manager.page
  const lost = yield* lostReplies(stand)
  yield* whoSees(stand)({ dana, address: lost.address })
  yield* lateArrivals(stand)(dana)
  yield* blockedImport(stand)(dana)
  yield* colleagueConfirms(stand)(dana)
  yield* twoTabs(stand)(dana)
  yield* ownConfirm(stand)(dana)
  yield* removedImport(stand)(dana)
  yield* ownership(stand)(dana)
  const files = yield* recounted(read)
  yield* ensure(`At the end the site holds ${Formatter.formatJson(files)}.`)(Eq.equals(files, expected))
  yield* holdsSettled(read)
  const confirms = yield* stand.confirms
  yield* ensure(`${presses} presses of Import sent ${confirms} Confirm requests.`)(confirms === presses)

  const seconds = Math.round(((yield* Clock.currentTimeMillis) - begun) / 1000)
  const record = { verdict: "PASS", chromium: manager.version, seconds, confirms, files, traffic: lost.traffic }
  const report = A.join(
    [
      `Shared offline draft in Chromium ${record.chromium}, ${seconds} seconds.`,
      "Begin, piece, finish, match and edit: each dropped once and answered once without the answer, the browser closed after each. One import, one match and one edit. The five late copies changed nothing.",
      "A begin that arrived after its file was given up became no import. A choice and its withdrawal arrived late in both orders: the withdrawal first kept the choice out, the choice first was recorded and undone. An old withdrawal left the choice made again alone.",
      "Uncertain, waiting, refused and held choices each kept Import from sending a Confirm, and the page said why.",
      "A colleague confirmed first: the page read the stored Result by itself and named the 2 choices it lacks.",
      "An edit in a second tab outlived the first tab's letting go of the copy.",
      "The review showed $12.33 and $13.45 before Confirm. The copy went once the Result was read, and a second file started.",
      "An import removed online kept its copy until a sign-out that asked first.",
      "A viewer, an access check without an answer, an ended session, another account and another organization sent nothing. A removed member's copy went and another membership's stayed.",
      `Confirm requests: ${confirms}, one for each press of Import that was not held back.`
    ],
    "\n"
  )
  yield* publishEvidence({ folder, json: Formatter.formatJson(record, { space: 2 }), report })
  yield* Console.log("PASS  " + report)
})

/**
 * Play the shared offline draft on a site of its own, and remove it.
 *
 * @category commands
 */
export const offlineImportSharingCommand = Command.make(name, {}, () =>
  play.pipe(Effect.scoped, Effect.catchTags(rehearsalFailures(name)))
).pipe(
  Command.withDescription("Share an offline draft between members, and lose, delay and refuse its requests"),
  example({
    words: "",
    does: "Builds this checkout, offers sharing on a site of its own, plays every drill in fresh Chromium profiles, and removes the site"
  })
)
