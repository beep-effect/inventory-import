/**
 * Every request that shares an offline draft is dropped once and answered once with the answer lost, and the browser is
 * closed each time. The site must end with one import that holds each choice once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Page } from "playwright-core"

import { fileChoiceNote } from "../../../../src/web/Offline/SharedWords.data.ts"
import { sampleFile } from "./ImportSample.rules.ts"
import type { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import type { Profile } from "./OfflineBrowser.task.ts"
import { ensure } from "./OfflineProbe.task.ts"
import { cold, screen, selectFile, visible } from "./OfflineScreens.task.ts"
import { step } from "./Sample.task.ts"
import { openReview } from "./SharingColleague.task.ts"
import type { Copy, Mishap } from "./SharingFaults.task.ts"
import { breakEvery, deliver } from "./SharingFaults.task.ts"
import type { SharingPurpose } from "./SharingRequest.rules.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import {
  allArrived,
  colleague,
  matchSku,
  opened,
  people,
  preparedProfile,
  readsQuantity,
  reviewAddress,
  sampleCopy,
  sharedNow,
  typeQuantity
} from "./SharingScreens.task.ts"
import type { SharedFile } from "./SharingStore.task.ts"
import { decided, fileShows, sharedFile } from "./SharingStore.task.ts"

type Failure = JourneyFailed | StepThrew

/** What the site holds of the file, as numbers. */
interface Held {
  readonly uploads: number
  readonly pieces: number
  readonly imports: number
  readonly matches: number
  readonly edits: number
}

const nothing: Held = { uploads: 0, pieces: 0, imports: 0, matches: 0, edits: 0 }

/** Each request in the order the page sends them, and what the site holds once it has handled it. */
const steps: ReadonlyArray<{ readonly purpose: SharingPurpose; readonly after: Held }> = [
  { purpose: "Begin", after: { ...nothing, uploads: 1 } },
  { purpose: "Piece", after: { ...nothing, uploads: 1, pieces: 1 } },
  { purpose: "Finish", after: { ...nothing, imports: 1 } },
  { purpose: "Match", after: { ...nothing, imports: 1, matches: 1 } },
  { purpose: "Edit", after: { ...nothing, imports: 1, matches: 1, edits: 1 } }
]

// The upload has become the import by then, so a late piece finds no upload. Every other request is answered as the
// first time.
const lateAnswers: ReadonlyArray<number> = [200, 404, 200, 200, 200]

const fileName = "lost-replies.csv"
const choices = 2

const held = ({ uploads, pieces, drafts, matches, edits }: SharedFile): Held => ({
  uploads,
  pieces,
  imports: drafts.length,
  matches,
  edits
})

const holdsExactly = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly when: string
    readonly expected: Held
  }): Effect.fn.Return<void, Failure> {
    yield* fileShows(stand.store)({
      fileName,
      what: input.when,
      enough: (file) => Eq.equals(held(file), input.expected)
    })
  })

/**
 * Open the page with one request broken, wait for the request that proves it, count what the site holds and close the
 * browser. Every retry of the page meets the same fault until then.
 */
const interrupted = (stand: SharingStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly purpose: SharingPurpose
    readonly mishap: Mishap
    readonly expected: Held
  }): Effect.fn.Return<Copy, Failure, Scope.Scope> {
    const { profile, purpose, mishap, expected } = input
    const session = yield* opened(stand)({ profile, offline: false })
    const fault = yield* breakEvery(session.context)({ purpose, mishap })
    yield* session.navigate
    const copy = yield* fault.met
    const when = `${purpose} was ${Str.toLowerCase(mishap)}`
    yield* holdsExactly(stand)({ when, expected })
    yield* session.close
    yield* stand.run.mark(when)
    return copy
  })

// The words a person reads before choosing, then a match and an edit made without a network.
const madeOffline = (stand: SharingStand) =>
  Effect.fnUntraced(function* (profile: Profile): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { run } = stand
    const path = yield* sampleCopy(run)({ name: fileName, renamed: true })
    const session = yield* opened(stand)({ profile, offline: true })
    const { page } = session
    yield* profile.start
    yield* cold(session)("Choose a synthetic CSV")
    yield* visible(page)(fileChoiceNote)
    yield* screen(run)(page)("02-before-choosing")
    yield* selectFile(page)(path)
    yield* matchSku(page)
    yield* typeQuantity(page)({ sku: "SHH-9574", value: "3846" })
    yield* visible(page)(`Saved on this device · Pending actions ${choices}`)
    yield* visible(page)("On this device for now. It will be shared with colleagues who can see imports.")
    yield* screen(run)(page)("03-made-offline")
    yield* session.close
    yield* holdsExactly(stand)({ when: "Before the browser was online", expected: nothing })
  })

/**
 * Share a file through ten interrupted attempts, five requests dropped and five answers lost, each followed by a new
 * browser process. Give the address of the import and what the private page asked for.
 *
 * @category programs
 */
export const lostReplies = Effect.fn("journey.sharing.lostReplies")(function* (
  stand: SharingStand
): Effect.fn.Return<
  { readonly address: string; readonly traffic: Effect.Success<Profile["counts"]> },
  Failure,
  FileSystem.FileSystem | Scope.Scope
> {
  const { run } = stand
  const profile = yield* preparedProfile(stand)({ member: people.marcus, name: "01-prepare" })
  yield* madeOffline(stand)(profile)
  let before = nothing
  let late: ReadonlyArray<Copy> = []
  for (const { purpose, after } of steps) {
    const copy = yield* interrupted(stand)({ profile, purpose, mishap: "Dropped", expected: before })
    late = A.append(late, copy)
    yield* interrupted(stand)({ profile, purpose, mishap: "Lost", expected: after })
    before = after
  }
  const session = yield* opened(stand)({ profile, offline: false })
  const { page } = session
  yield* session.navigate
  yield* allArrived(page)(choices)
  yield* visible(page)(sharedNow)
  yield* readsQuantity(page)({ sku: "SHH-9574", value: "3846" })
  yield* holdsExactly(stand)({ when: "After ten interruptions", expected: before })
  const file = yield* sharedFile(stand.store)(fileName)
  yield* ensure("The import does not hold the quantity typed offline.")(
    decided({ file, row: "row-2", text: '"quantityOnHand":"3846"' })
  )
  yield* screen(run)(page)("04-shared")
  // The five requests that never arrived reach the site now, after the page sent each of them again.
  const answers = yield* Effect.forEach(late, (copy) => deliver(session.context)(copy), { concurrency: 1 })
  const statuses = A.map(answers, ({ status }) => status)
  yield* ensure(`The five late requests were answered ${A.join(A.map(statuses, String), ", ")}.`)(
    Eq.equals(statuses, lateAnswers)
  )
  yield* holdsExactly(stand)({ when: "After five late requests", expected: before })
  const address = yield* reviewAddress(page)
  yield* session.close
  const traffic = yield* profile.counts
  yield* ensure("The private page sent something other than its own files, the access check and the shared draft.")(
    traffic.unexpected === 0 && traffic.sockets === 0 && traffic.sharing > 0
  )
  return { address, traffic }
})

const namesNothing = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, Failure> {
  const text = yield* step(() => page.locator("body").innerText())
  yield* ensure("A member of another organization sees the shared import.")(
    !A.some([fileName, "SHH-9574", people.marcus], (words) => Str.includes(words)(text))
  )
})

/**
 * A colleague reads the shared import with its choices. A member of another organization finds it neither in the list
 * nor at its address.
 *
 * @category programs
 */
export const whoSees = (stand: SharingStand) =>
  Effect.fn("journey.sharing.whoSees")(function* (input: {
    readonly dana: Page
    readonly address: string
  }): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
    const { dana, address } = input
    const { run } = stand
    yield* step(() => dana.goto(run.origin + "/import"))
    yield* visible(dana)(fileName)
    yield* openReview(dana)({ address, fileName })
    yield* visible(dana)("Changed by Marcus Oyelaran")
    const first = dana.getByRole("row").filter({ hasText: "SHH-9574" }).first()
    yield* step(() => first.getByText("3,846").first().waitFor())
    yield* screen(run)(dana)("05-colleague-sees")
    const elena = yield* colleague(stand)(people.elena)
    yield* step(() => elena.page.goto(run.origin + "/import"))
    yield* visible(elena.page)(sampleFile.firstScreen)
    yield* namesNothing(elena.page)
    yield* step(() => elena.page.goto(address))
    yield* visible(elena.page)("This import is not here any more")
    yield* namesNothing(elena.page)
    yield* screen(run)(elena.page)("06-other-organization")
    yield* elena.close
  })
