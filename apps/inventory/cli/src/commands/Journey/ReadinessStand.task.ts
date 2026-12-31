/**
 * What the drills of the readiness journey share: browsers that send nothing, files chosen and opened again, and what
 * the page and its database then hold.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { BrowserContext, Page } from "playwright-core"

import { indexKey } from "../../../../src/web/Offline/Index.data.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { privateIndex } from "./OfflineAccess.task.ts"
import type { Profile, Session } from "./OfflineBrowser.task.ts"
import { ensure, reserveOf, savedState } from "./OfflineProbe.task.ts"
import { cold, selectFile, visible } from "./OfflineScreens.task.ts"
import type { MadeFile } from "./ReadinessFiles.task.ts"
import { step, stepLimit } from "./Sample.task.ts"
import type { SharingStand } from "./SharingScreens.task.ts"
import { chosenOffline, opened, people, preparedProfile } from "./SharingScreens.task.ts"

/**
 * How a step of a drill can fail.
 *
 * @category errors
 */
export type Failure = JourneyFailed | StepThrew

/**
 * What a drill leaves in the record: counts, sizes, times and states only.
 *
 * @category models
 */
export type Reading = Readonly<Record<string, unknown>>

/**
 * The site and the browsers of the readiness journey.
 *
 * @category models
 */
export interface ReadinessStand extends SharingStand {
  /** A browser nobody has used, whose requests to share a draft are lost, so that its draft stays its own. */
  readonly unshared: SharingStand["profile"]
  /** Lets this browser copy the inventory. In every other one the inventory was never synced. */
  readonly offer: (context: BrowserContext) => Effect.Effect<void, StepThrew>
}

/**
 * The stand with browsers that share nothing.
 *
 * @category constructors
 */
export const alone = (stand: ReadinessStand): ReadinessStand => ({ ...stand, profile: stand.unshared })

/**
 * The stand with one browser, for steps in which the site was started again.
 *
 * @category constructors
 */
export const within =
  (stand: ReadinessStand) =>
  (profile: Profile): ReadinessStand => ({
    ...stand,
    profile: Effect.succeed(profile),
    unshared: Effect.succeed(profile)
  })

/**
 * Prepare a new browser for Marcus, who may edit and is in the organization of the online inventory.
 *
 * @category constructors
 */
export const preparedFor = (stand: ReadinessStand) => (name: string) =>
  preparedProfile(stand)({ member: people.marcus, name })

/**
 * Wait for the page to say that the draft is saved.
 *
 * @category getters
 */
export const isSaved = (page: Page) => visible(page)("Saved on this device")

/**
 * Choose a file in a prepared browser without a connection, and wait until it is saved.
 *
 * @category constructors
 */
export const savedOffline = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly path: string
  }): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* chosenOffline(stand)(input)
    yield* isSaved(session.page)
    return session
  })

/**
 * Open the offline page in a closed browser without a connection, and wait for its words.
 *
 * @category constructors
 */
export const openedCold = (stand: ReadinessStand) =>
  Effect.fnUntraced(function* (input: {
    readonly profile: Profile
    readonly words: string | RegExp
  }): Effect.fn.Return<Session, Failure, Scope.Scope> {
    const session = yield* opened(stand)({ profile: input.profile, offline: true })
    yield* cold(session)(input.words)
    return session
  })

/**
 * Choose a file in an open offline page and wait until its draft is saved.
 *
 * @category programs
 */
export const saveFile = (page: Page) => (file: Pick<MadeFile, "path" | "name">) =>
  selectFile(page)(file.path).pipe(Effect.andThen(visible(page)("Review " + file.name)), Effect.andThen(isSaved(page)))

/** The five outcomes of a review. */
export type Outcomes = Readonly<Record<"ready" | "decide" | "cannot" | "left" | "already", number>>

const line = /^Ready (\d+) · Needs a decision (\d+) · Cannot import (\d+) · Left out (\d+) · Already there (\d+)$/

/**
 * The five outcomes as the offline review counts them.
 *
 * @category getters
 */
export const outcomesOffline = Effect.fn("journey.readiness.outcomesOffline")(function* (
  page: Page
): Effect.fn.Return<Outcomes, Failure> {
  const shown = page.getByText(line).first()
  yield* step(() => shown.waitFor({ timeout: stepLimit }))
  const words = yield* step(() => shown.innerText())
  const counts = Str.match(line)(words).pipe(O.map((found) => A.map(A.drop(A.fromIterable(found), 1), Number)))
  if (O.isNone(counts)) return yield* JourneyFailed.make({ message: `The offline review counts read "${words}".` })
  const [ready = 0, decide = 0, cannot = 0, left = 0, already = 0] = counts.value
  return { ready, decide, cannot, left, already }
})

/**
 * Check that the saved draft holds every row of the file once and in order, and give the draft.
 *
 * @category getters
 */
export const wholeDraft = (page: Page) =>
  Effect.fnUntraced(function* (file: Pick<MadeFile, "name" | "rows">): Effect.fn.Return<SavedDraft, Failure> {
    const state = yield* savedState(page)
    const { chunks, start } = state.draft.source
    const rows = A.flatMap(chunks, (chunk) => A.fromIterable(chunk.rows))
    yield* ensure(`The saved draft does not hold the ${file.rows} rows of ${file.name} once and in order.`)(
      start.head.fileName === file.name &&
        start.rowCount === file.rows &&
        chunks.length === start.chunkCount &&
        rows.length === file.rows &&
        A.every(rows, (row, index) => row.rowNumber === index + 2)
    )
    return state
  })

/**
 * A draft as the worker told of it, with the rows of its file.
 *
 * @category models
 */
export type SavedDraft = Effect.Success<ReturnType<typeof savedState>>

/**
 * Check that the page still holds the draft it held before: every cell of its file, and every choice in its place.
 *
 * @category getters
 */
export const unchanged = (page: Page) =>
  Effect.fnUntraced(function* (before: SavedDraft): Effect.fn.Return<void, Failure> {
    const { draft, record } = yield* savedState(page)
    yield* ensure("The draft is not the one that was saved.")(Eq.equals(record, before.record))
    yield* ensure("The rows of the draft are not those that were saved.")(
      Eq.equals(draft.source.chunks, before.draft.source.chunks)
    )
  })

// Each runs in the page. Its type says that it gives a Promise, which Playwright waits for.
const pageDatabases: IDBFactory["databases"] = () => indexedDB.databases()
const pageShells: CacheStorage["keys"] = () => caches.keys()
const pageWorkers: ServiceWorkerContainer["getRegistrations"] = () => navigator.serviceWorker.getRegistrations()

/**
 * The names of this browser's databases that belong to the offline import.
 *
 * @category getters
 */
export const databases = (page: Page) =>
  step(() => page.evaluate(pageDatabases)).pipe(
    Effect.map((found) =>
      A.filterMap(
        found,
        Filter.fromPredicateOption(({ name }) => O.fromNullishOr(name).pipe(O.filter(Str.includes("private-csv-"))))
      )
    )
  )

/**
 * What this browser keeps for the offline import: the record of who it is prepared for, copies of the page, databases
 * and service workers. A browser that never opted in, or was cleared, keeps none of it.
 *
 * @category getters
 */
export const keptParts = (page: Page) =>
  Effect.all(
    {
      record: step(() => page.evaluate((key) => (localStorage.getItem(key) === null ? 0 : 1), indexKey)),
      shells: step(() => page.evaluate(pageShells)).pipe(Effect.map(A.length)),
      databases: databases(page).pipe(Effect.map(A.length)),
      workers: step(() => page.evaluate(pageWorkers)).pipe(Effect.map(A.length))
    },
    { concurrency: 1 }
  )

/**
 * Check that this browser keeps nothing for the offline import.
 *
 * @category programs
 */
export const keepsNothing = (page: Page) =>
  Effect.fnUntraced(function* (whose: string): Effect.fn.Return<void, Failure> {
    const { databases, record, shells, workers } = yield* keptParts(page)
    yield* ensure(`${whose} still keeps a part of the offline import.`)(record + shells + databases + workers === 0)
  })

/**
 * The one membership this browser is prepared for.
 *
 * @category getters
 */
export const onlyEntry = Effect.fn("journey.readiness.onlyEntry")(function* (
  page: Page
): Effect.fn.Return<Effect.Success<ReturnType<typeof privateIndex>>["entries"][number], Failure> {
  const { entries } = yield* privateIndex(page)
  const [entry] = entries
  if (entries.length !== 1 || entry === undefined)
    return yield* JourneyFailed.make({ message: `This browser is prepared for ${entries.length} memberships.` })
  return entry
})

/**
 * Whether the reserve that a full disk gives up first is there.
 *
 * @category getters
 */
export const hasReserve = Effect.fn("journey.readiness.hasReserve")(function* (
  page: Page
): Effect.fn.Return<boolean, Failure> {
  const { enrollment } = yield* onlyEntry(page)
  const found = yield* databases(page)
  return A.contains(found, reserveOf(enrollment))
})

/**
 * Ask again until the answer is the wanted one, or fail with what it was.
 *
 * @category programs
 */
export const until = <T>(input: {
  readonly what: string
  readonly read: Effect.Effect<T, Failure>
  readonly enough: (value: T) => boolean
}): Effect.Effect<T, Failure> =>
  input.read.pipe(
    Effect.repeat({ schedule: Schedule.spaced("200 millis"), until: input.enough }),
    Effect.timeoutOption(stepLimit),
    Effect.flatMap(
      O.match({
        onSome: Effect.succeed,
        onNone: () =>
          input.read.pipe(
            Effect.flatMap((now) =>
              Effect.fail(JourneyFailed.make({ message: `${input.what}: it stayed ${Formatter.formatJson(now)}.` }))
            )
          )
      })
    )
  )

/** What a drill needs of the journey around it. */
export type Drill<Out> = Effect.Effect<Out, Failure, FileSystem.FileSystem | Scope.Scope>
