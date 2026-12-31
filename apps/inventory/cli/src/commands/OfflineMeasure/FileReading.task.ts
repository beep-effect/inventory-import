/**
 * One file taken through the app's own offline page as a person takes it: chosen, edited, opened again in a new
 * browser without a network, and used from a second tab. Each phase has its own time, peak memory and stored bytes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { Page } from "playwright-core"

import type { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import type { BrowserMissing, StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import type { Profile, Session } from "../Journey/OfflineBrowser.task.ts"
import { press, selectFile, visible } from "../Journey/OfflineScreens.task.ts"
import { step } from "../Journey/Sample.task.ts"
import { conditions, firstLine, measureFolder, measureProfile, measured } from "./MeasureSession.task.ts"
import type { Measured, MeasuredKind, Phase } from "./OfflineMeasure.schema.ts"
import { FileReading, Outcome, Seen } from "./OfflineMeasure.schema.ts"
import type { PageSite } from "./PageSite.task.ts"
import type { Resting } from "./PageWatch.task.ts"
import { compared, longestWait, requestsSince, resting, showing, statusOf, watchRequests } from "./PageWatch.task.ts"

const moreEdits = 9
const patience = "3 minutes"

/**
 * Run the phases in order and stop after the first that was refused: what comes after would measure something else.
 *
 * @category programs
 */
export const untilRefused = Effect.fn("OfflineMeasure.untilRefused")(function* <E, R>(
  phases: ReadonlyArray<Effect.Effect<Measured, E, R>>
): Effect.fn.Return<ReadonlyArray<Measured>, E, R> {
  let reached = A.empty<Measured>()
  for (const phase of phases) {
    const one = yield* phase
    yield* Console.error(`${one.phase}: ${one.outcome._tag} in ${Duration.format(one.outcome.took)}`)
    reached = A.append(reached, one)
    if (Outcome.guards.Refused(one.outcome)) break
  }
  return reached
})

const endedWell = (phases: ReadonlyArray<Measured>): boolean =>
  A.every(phases, ({ outcome }) => Outcome.guards.Done(outcome))

/** Work that fails, or never ends, is a refusal with what the browser said. */
const outcomeOf = Effect.fnUntraced(function* (
  run: (start: number) => Effect.Effect<Outcome, StepThrew>
): Effect.fn.Return<Outcome> {
  const start = yield* Clock.currentTimeMillis
  const refused = (why: string) =>
    Clock.currentTimeMillis.pipe(
      Effect.map((now) => Outcome.cases.Refused.make({ took: Duration.millis(now - start), why }))
    )
  return yield* run(start).pipe(
    Effect.timeoutOrElse({ duration: patience, orElse: () => refused(`The page did not rest within ${patience}`) }),
    Effect.catch(({ thrown }) => refused(firstLine(thrown)))
  )
})

/** The page's own words say whether it saved. A table alone does not: it stays on screen after a failed save. */
const isSaved = ({ rows, status }: Resting) => O.isSome(rows) && Str.startsWith("Saved on this device")(status)

const seenOf = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly start: number
  readonly rest: Resting
}): Effect.fn.Return<Seen, StepThrew> {
  const { page, rest, start } = input
  const requests = yield* requestsSince({ page, since: start })
  const waited = yield* longestWait(requests)
  const answered = A.getSomes(A.map(requests, (one) => one.answered))
  return Seen.make({
    rows: rest.rows,
    ready: rest.ready,
    asks: O.some(requests.length),
    waited,
    drawing: O.map(A.last(answered), (at) => Duration.millis(Num.max(0, rest.at - at)))
  })
})

/** Do one thing on the page and wait until it is saved and on screen. */
const acted = (input: {
  readonly page: Page
  readonly act: Effect.Effect<unknown, StepThrew>
  readonly also?: (told: { readonly start: number; readonly rest: Resting }) => Effect.Effect<Partial<Seen>, StepThrew>
}): Effect.Effect<Outcome> => {
  const { act, page } = input
  return outcomeOf(
    Effect.fnUntraced(function* (start): Effect.fn.Return<Outcome, StepThrew> {
      const before = yield* statusOf(page)
      yield* act
      const rest = yield* resting({ page, before })
      const took = Duration.millis(rest.at - start)
      if (!isSaved(rest)) return Outcome.cases.Refused.make({ took, why: rest.status })
      const seen = yield* seenOf({ page, start, rest })
      const also = input.also === undefined ? {} : yield* input.also({ start, rest })
      return Outcome.cases.Done.make({ took, seen: Seen.make(Struct.assign(seen, also)) })
    })
  )
}

const chosen = (input: { readonly page: Page; readonly path: string }) => {
  const { page, path } = input
  return acted({
    page,
    act: selectFile(page)(path),
    also: Effect.fnUntraced(function* ({ start }): Effect.fn.Return<Partial<Seen>, StepThrew> {
      const requests = yield* requestsSince({ page, since: start })
      const save = A.findFirst(requests, ({ kind }) => kind === "Stage")
      return { reading: O.map(save, ({ at }) => Duration.millis(at - start)) }
    })
  })
}

const edited = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly nth: number
}): Effect.fn.Return<Outcome> {
  const { nth, page } = input
  const field = page.locator('input[aria-label^="Quantity on hand for "]').nth(nth)
  // Typing comes first: the time starts with the key that saves.
  const typed = yield* Effect.result(step(() => field.fill(`${7000 + nth}`)))
  return yield* acted({ page, act: Effect.fromResult(typed).pipe(Effect.andThen(step(() => field.press("Enter")))) })
})

/** Nine more saves, one after another, as one outcome: the time of all, and the longest wait among them. */
const editsMore = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<Outcome> {
  let outcome = yield* edited({ page, nth: 1 })
  for (let nth = 2; nth <= moreEdits && Outcome.guards.Done(outcome); nth++) {
    const next = yield* edited({ page, nth })
    const took = Duration.sum(outcome.took, next.took)
    outcome = Outcome.guards.Refused(next)
      ? Outcome.cases.Refused.make({ took, why: next.why })
      : Outcome.cases.Done.make({ took, seen: worstOf({ one: outcome.seen, other: next.seen }) })
  }
  return outcome
})

const longer = ({
  one,
  other
}: {
  readonly one: O.Option<Duration.Duration>
  readonly other: O.Option<Duration.Duration>
}) =>
  O.match(O.all([one, other]), {
    onNone: () => O.orElse(one, () => other),
    onSome: ([held, each]) => held.pipe(Duration.max(each), O.some)
  })

const worstOf = ({ one, other }: { readonly one: Seen; readonly other: Seen }): Seen =>
  Seen.make(
    Struct.assign(other, {
      asks: O.map(O.all([one.asks, other.asks]), ([before, after]) => before + after),
      waited: longer({ one: one.waited, other: other.waited }),
      drawing: longer({ one: one.drawing, other: other.drawing })
    })
  )

interface Measuring {
  readonly site: PageSite
  readonly profile: Profile
  readonly path: string
  readonly items: number
  /** Whether the work is first saved by the version before, and upgraded when it is opened again. */
  readonly upgrade: boolean
}

type Needs = FileSystem.FileSystem | Scope.Scope

/** Every database worker of this browser then runs the migrations of the version before. */
const asBefore = (session: Session) =>
  step(() =>
    session.context.addInitScript(() => {
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options?.name === "private-csv" ? { ...options, name: "private-csv-prior" } : options)
        }
      }
    })
  )

const prepared = Effect.fnUntraced(function* ({
  profile,
  site,
  upgrade
}: Measuring): Effect.fn.Return<Session, JourneyFailed | StepThrew, Needs> {
  const session = yield* profile.open(false)
  const { page } = session
  yield* watchRequests(session.context)
  yield* site.offer(session.context)
  if (upgrade) yield* asBefore(session)
  yield* step(() => page.goto(site.origin))
  yield* press(page)("Sign in as Dana Whitfield")
  yield* step(() => page.getByRole("button", { name: /^Dana Whitfield\. Settings/ }).waitFor())
  yield* step(() => page.goto(`${site.origin}/prepare-offline-import`))
  yield* press(page)("Prepare this browser")
  yield* visible(page)("Ready for offline import")
  return session
})

/** The page with nothing on it yet: it says which files it takes. */
const awaiting = Effect.fnUntraced(function* (input: {
  readonly site: PageSite
  readonly page: Page
}): Effect.fn.Return<void, JourneyFailed | StepThrew> {
  const { page, site } = input
  yield* step(() => page.goto(`${site.origin}/offline-import/`))
  const { status } = yield* resting({ page, before: "" })
  const isReady = yield* step(() => page.locator("input[type=file]").first().isEnabled())
  if (!isReady) return yield* JourneyFailed.make({ message: `The offline page took no file: ${status}` })
})

const comparing = (page: Page) =>
  outcomeOf(
    Effect.fnUntraced(function* (start): Effect.fn.Return<Outcome, StepThrew> {
      const at = yield* compared(page)
      const { ready, rows } = yield* resting({ page, before: "" })
      return Outcome.cases.Done.make({ took: Duration.millis(at - start), seen: Seen.make({ rows, ready }) })
    })
  )

const firstBrowser = Effect.fnUntraced(function* (
  input: Measuring
): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, Needs> {
  const session = yield* prepared(input)
  const { page } = session
  yield* awaiting({ site: input.site, page })
  const phase = (one: { readonly phase: Phase; readonly run: Effect.Effect<Outcome> }) => measured({ session, ...one })
  const reached = yield* untilRefused([
    phase({ phase: "Choose", run: chosen({ page, path: input.path }) }),
    ...(input.items > 0 ? [phase({ phase: "Compare", run: comparing(page) })] : []),
    phase({ phase: "FirstEdit", run: edited({ page, nth: 0 }) }),
    phase({ phase: "NineMoreEdits", run: editsMore(page) })
  ])
  yield* session.close
  return reached
}, Effect.scoped)

const reopened = (input: { readonly page: Page; readonly origin: string }) =>
  acted({ page: input.page, act: step(() => input.page.goto(`${input.origin}/offline-import/`)) })

/** A new browser on the same profile, without a network. */
const nextBrowser = Effect.fnUntraced(function* (input: {
  readonly from: Measuring
  readonly phase: "Upgrade" | "Reopen"
}): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, Needs> {
  const { from, phase } = input
  const session = yield* from.profile.open(true)
  yield* watchRequests(session.context)
  const run = reopened({ page: session.page, origin: from.site.origin })
  const reached = yield* untilRefused([measured({ session, phase, run })])
  yield* session.close
  return reached
}, Effect.scoped)

/** When the other tab shows what this one saved, from the same start. */
const seenElsewhere =
  (other: Page) =>
  ({ rest, start }: { readonly start: number; readonly rest: Resting }): Effect.Effect<Partial<Seen>, StepThrew> =>
    showing({ page: other, status: rest.status }).pipe(
      Effect.map((at) => ({ elsewhere: O.some(Duration.millis(Num.max(0, at - start))) }))
    )

/**
 * The first tab holds the database, so the second one has to ask it for everything. Both are without a network: with
 * one, the second tab checks access again and takes over, and the first tab is closed to the person.
 */
const twoTabs = Effect.fnUntraced(function* (
  input: Measuring
): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, Needs> {
  const { profile, site } = input
  const session = yield* profile.open(true)
  yield* watchRequests(session.context)
  const first = session.page
  yield* reopened({ page: first, origin: site.origin })
  const second = yield* step(() => session.context.newPage())
  const field = second.locator('input[aria-label^="Quantity on hand for "]').nth(10)
  const reached = yield* untilRefused([
    measured({ session, phase: "SecondTab", run: reopened({ page: second, origin: site.origin }) }),
    measured({
      session,
      phase: "EditAcross",
      run: acted({
        page: second,
        act: step(() => field.fill("7010")).pipe(Effect.andThen(step(() => field.press("Enter")))),
        also: seenElsewhere(first)
      })
    })
  ])
  yield* session.close
  return reached
}, Effect.scoped)

const firstSaveAcross = Effect.fnUntraced(function* (
  input: Measuring
): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, Needs> {
  const { path, site } = input
  const session = yield* prepared(input)
  yield* step(() => session.context.setOffline(true))
  yield* awaiting({ site, page: session.page })
  const second = yield* step(() => session.context.newPage())
  yield* awaiting({ site, page: second })
  const reached = yield* untilRefused([
    measured({
      session,
      phase: "ChooseAcross",
      run: acted({ page: second, act: selectFile(second)(path), also: seenElsewhere(session.page) })
    })
  ])
  yield* session.close
  return reached
}, Effect.scoped)

/**
 * What one reading takes.
 *
 * @category models
 */
export interface Reading {
  readonly kind: MeasuredKind
  readonly bytes: Uint8Array
  readonly rows: number
  readonly columns: number
  readonly items: number
  readonly upgrade: boolean
}

/**
 * Take one file through fresh profiles and give the record.
 *
 * @category programs
 */
export const readingOf = Effect.fn("OfflineMeasure.readingOf")(function* (input: {
  readonly site: PageSite
  readonly wanted: Reading
}): Effect.fn.Return<
  FileReading,
  BrowserMissing | JourneyFailed | StepThrew | ToolUnstarted,
  App | FileSystem.FileSystem | Journey | Scope.Scope
> {
  const { site, wanted } = input
  const { bytes, columns, items, kind, rows, upgrade } = wanted
  const machine = yield* conditions
  const fs = yield* FileSystem.FileSystem
  const folder = yield* measureFolder
  const path = `${folder}/${kind === "Csv" ? "measured.csv" : "measured.xlsx"}`
  yield* fs.writeFile(path, bytes).pipe(JourneyFailed.mapError())
  const fresh = Effect.gen(function* () {
    const profile = yield* measureProfile({ folder, origin: site.origin, feed: items > 0 })
    return { site, profile, path, items, upgrade }
  })
  const one = yield* fresh
  const parts: ReadonlyArray<Effect.Effect<ReadonlyArray<Measured>, JourneyFailed | StepThrew, Needs>> = [
    firstBrowser(one),
    ...(upgrade ? [nextBrowser({ from: one, phase: "Upgrade" })] : []),
    nextBrowser({ from: one, phase: "Reopen" }),
    twoTabs(one)
  ]
  let phases = A.empty<Measured>()
  for (const part of parts) {
    if (!endedWell(phases)) break
    const reached = yield* part
    phases = A.appendAll(phases, reached)
  }
  // The first save from another tab starts on an empty profile, so it is measured whatever came of the rest.
  const other = yield* fresh
  const across = yield* firstSaveAcross(Struct.assign(other, { upgrade: false }))
  const version = yield* Effect.scoped(one.profile.open(true)).pipe(Effect.map((session) => session.version))
  const conditionsThen = yield* machine(version)
  return FileReading.make({
    kind,
    rows,
    columns,
    items,
    size: ByteSize.bytes(bytes.length),
    conditions: conditionsThen,
    phases: A.appendAll(phases, across)
  })
}, Effect.scoped)
