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
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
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
import {
  compared,
  longestWait,
  quantityCells,
  requestsSince,
  resting,
  restingEdited,
  showing,
  spellsOf,
  statusOf,
  watchRequests
} from "./PageWatch.task.ts"

const moreEdits = 9
/** Longer than the page's own longest wait: it looks for its worker, saves for three minutes and reads for three. */
const patience = "10 minutes"

/** The phases measured so far. They outlive a run that fails. */
type Reached = Ref.Ref<ReadonlyArray<Measured>>

/**
 * Run the phases in order, keep each at once, and stop after the first that was refused: what comes after would measure
 * something else.
 *
 * @category programs
 */
export const untilRefused = Effect.fn("OfflineMeasure.untilRefused")(function* <E, R>(input: {
  readonly phases: ReadonlyArray<Effect.Effect<Measured, E, R>>
  readonly reached: Reached
}): Effect.fn.Return<void, E, R> {
  for (const phase of input.phases) {
    const one = yield* phase
    yield* Console.error(`${one.phase}: ${one.outcome._tag} in ${Duration.format(one.outcome.took)}`)
    yield* Ref.update(input.reached, A.append(one))
    if (Outcome.guards.Refused(one.outcome)) break
  }
})

const endedWell = (phases: ReadonlyArray<Measured>): boolean =>
  A.every(phases, ({ outcome }) => Outcome.guards.Done(outcome))

/** One part of a run, on a browser of its own. */
type Part<R> = (reached: Reached) => Effect.Effect<void, JourneyFailed | StepThrew, R>

const whyStopped = (failure: JourneyFailed | StepThrew): string =>
  failure._tag === "StepThrew" ? `The browser could not be driven: ${firstLine(failure.thrown)}` : failure.message

/**
 * Run the parts in order as long as every phase ended well, and the last one whatever came of the rest. A failure after
 * the first phase ends the run and keeps what was reached.
 *
 * @category programs
 */
export const runParts = Effect.fn("OfflineMeasure.runParts")(function* <R>(input: {
  readonly parts: ReadonlyArray<Part<R>>
  readonly last: Part<R>
}): Effect.fn.Return<
  { readonly phases: ReadonlyArray<Measured>; readonly stopped: O.Option<string> },
  JourneyFailed | StepThrew,
  R
> {
  const reached = yield* Ref.make<ReadonlyArray<Measured>>([])
  const goingWell = (part: Part<R>) =>
    Ref.get(reached).pipe(
      Effect.map(endedWell),
      Effect.flatMap((well) => (well ? part(reached) : Effect.void))
    )
  const run = yield* Effect.forEach(input.parts, goingWell, { concurrency: 1, discard: true }).pipe(
    Effect.andThen(input.last(reached)),
    Effect.result
  )
  const phases = yield* Ref.get(reached)
  if (Result.isFailure(run) && A.isReadonlyArrayEmpty(phases)) return yield* run.failure
  return { phases, stopped: Result.isFailure(run) ? run.failure.pipe(whyStopped, O.some) : O.none() }
})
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

interface Beside {
  readonly start: number
  readonly rest: Resting
}

/**
 * Adds what is read beside an act that ended well. It has a limit of its own and never undoes the act: where it fails,
 * the record says what is missing.
 *
 * @category programs
 */
export const withBeside = Effect.fn("OfflineMeasure.withBeside")(function* <R>(input: {
  readonly outcome: Outcome
  readonly beside: Effect.Effect<Partial<Seen>, StepThrew, R>
  /** What is missing when the time runs out. */
  readonly late: string
}): Effect.fn.Return<Outcome, never, R> {
  const { beside, late, outcome } = input
  if (Outcome.guards.Refused(outcome)) return outcome
  const missed = (why: string): Partial<Seen> => ({ missed: O.some(why) })
  const more = yield* beside.pipe(
    Effect.timeoutOrElse({ duration: patience, orElse: () => Effect.succeed(missed(`${late} within ${patience}`)) }),
    Effect.catch(({ thrown }) => Effect.succeed(missed(firstLine(thrown))))
  )
  return Outcome.cases.Done.make({ took: outcome.took, seen: Seen.make(Struct.assign(outcome.seen, more)) })
})

/** One act of the person, up to the page at rest after it. */
type Act = Effect.Effect<Resting, StepThrew>

/** An act after which the status line cannot read as it did before. */
const untilNews = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly act: Effect.Effect<unknown, StepThrew>
}): Effect.fn.Return<Resting, StepThrew> {
  const { act, page } = input
  const before = yield* statusOf(page)
  yield* act
  return yield* resting({ page, before })
})

/** Do one thing on the page and wait until it is saved and on screen. */
const acted = (input: {
  readonly page: Page
  readonly act: Act
  /** What to read once the page rests, inside the limit of the act. */
  readonly also?: (start: number) => Effect.Effect<Partial<Seen>, StepThrew>
  /** Hears when the act began and how the page rested, once it was saved. */
  readonly saved?: (told: Beside) => void
}): Effect.Effect<Outcome> => {
  const { act, page } = input
  return outcomeOf(
    Effect.fnUntraced(function* (start): Effect.fn.Return<Outcome, StepThrew> {
      const rest = yield* act
      const took = Duration.millis(rest.at - start)
      if (!isSaved(rest)) return Outcome.cases.Refused.make({ took, why: rest.status })
      const seen = yield* seenOf({ page, start, rest })
      const also = input.also === undefined ? {} : yield* input.also(start)
      input.saved?.({ start, rest })
      return Outcome.cases.Done.make({ took, seen: Seen.make(Struct.assign(seen, also)) })
    })
  )
}

const choosing = ({ page, path }: { readonly page: Page; readonly path: string }): Act =>
  untilNews({ page, act: selectFile(page)(path) })

const chosen = (input: { readonly page: Page; readonly path: string }) => {
  const { page, path } = input
  return acted({
    page,
    act: choosing({ page, path }),
    also: Effect.fnUntraced(function* (start): Effect.fn.Return<Partial<Seen>, StepThrew> {
      const requests = yield* requestsSince({ page, since: start })
      const save = A.findFirst(requests, ({ kind }) => kind === "Stage")
      return { reading: O.map(save, ({ at }) => Duration.millis(at - start)) }
    })
  })
}

const quantityFor = (nth: number) => `${7000 + nth}`

const typing = ({ nth, page }: { readonly page: Page; readonly nth: number }) =>
  step(() => page.locator(quantityCells).nth(nth).fill(quantityFor(nth)))

/** Enter saves what was typed into one cell. */
const editing = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly nth: number
}): Effect.fn.Return<Resting, StepThrew> {
  const { nth, page } = input
  const spells = yield* spellsOf(page)
  yield* step(() => page.locator(quantityCells).nth(nth).press("Enter"))
  return yield* restingEdited({ page, edit: { nth, value: quantityFor(nth), spells } })
})

const edited = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly nth: number
}): Effect.fn.Return<Outcome> {
  const { nth, page } = input
  // Typing comes first: the time starts with the key that saves.
  const typed = yield* Effect.result(typing({ page, nth }))
  return yield* acted({ page, act: Effect.fromResult(typed).pipe(Effect.andThen(editing({ page, nth }))) })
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

interface Running extends Measuring {
  readonly reached: Reached
}

const firstBrowser = Effect.fnUntraced(function* (
  input: Running
): Effect.fn.Return<void, JourneyFailed | StepThrew, Needs> {
  const session = yield* prepared(input)
  const { page } = session
  yield* awaiting({ site: input.site, page })
  const phase = (one: { readonly phase: Phase; readonly run: Effect.Effect<Outcome> }) => measured({ session, ...one })
  const phases = [
    phase({ phase: "Choose", run: chosen({ page, path: input.path }) }),
    ...(input.items > 0 ? [phase({ phase: "Compare", run: comparing(page) })] : []),
    phase({ phase: "FirstEdit", run: edited({ page, nth: 0 }) }),
    phase({ phase: "NineMoreEdits", run: editsMore(page) })
  ]
  yield* untilRefused({ phases, reached: input.reached })
  yield* session.close
}, Effect.scoped)

const reopened = (input: { readonly page: Page; readonly origin: string }) =>
  acted({
    page: input.page,
    act: untilNews({ page: input.page, act: step(() => input.page.goto(`${input.origin}/offline-import/`)) })
  })

/** A new browser on the same profile, without a network. */
const nextBrowser = Effect.fnUntraced(function* (input: {
  readonly from: Running
  readonly phase: "Upgrade" | "Reopen"
}): Effect.fn.Return<void, JourneyFailed | StepThrew, Needs> {
  const { from, phase } = input
  const session = yield* from.profile.open(true)
  yield* watchRequests(session.context)
  const run = reopened({ page: session.page, origin: from.site.origin })
  yield* untilRefused({ phases: [measured({ session, phase, run })], reached: from.reached })
  yield* session.close
}, Effect.scoped)

/** Do one thing on a page, and read when the other tab shows what was saved, from the same start. */
const actedAcross = Effect.fnUntraced(function* (input: {
  readonly page: Page
  readonly other: Page
  readonly act: Act
}): Effect.fn.Return<Outcome> {
  const { act, other, page } = input
  let told = O.none<Beside>()
  const outcome = yield* acted({
    page,
    act,
    saved: (now) => {
      told = O.some(now)
    }
  })
  if (O.isNone(told)) return outcome
  const { rest, start } = told.value
  const beside = showing({ page: other, status: rest.status }).pipe(
    Effect.map((at) => ({ elsewhere: O.some(Duration.millis(Num.max(0, at - start))) }))
  )
  return yield* withBeside({ outcome, beside, late: "The other tab did not show it" })
})

/**
 * The second tab's outcome, unless the first one did not open: then that is the refusal, and it names the first tab.
 *
 * @category programs
 */
export const afterFirst = <R>(input: {
  readonly first: Outcome
  readonly second: Effect.Effect<Outcome, never, R>
}): Effect.Effect<Outcome, never, R> =>
  Outcome.match(input.first, {
    Refused: ({ took, why }) => Effect.succeed(Outcome.cases.Refused.make({ took, why: `The first tab: ${why}` })),
    Done: () => input.second
  })

/**
 * The first tab holds the database, so the second one has to ask it for everything. Both are without a network: with
 * one, the second tab checks access again and takes over, and the first tab is closed to the person.
 */
const twoTabs = Effect.fnUntraced(function* (input: Running): Effect.fn.Return<void, JourneyFailed | StepThrew, Needs> {
  const { profile, site } = input
  const session = yield* profile.open(true)
  yield* watchRequests(session.context)
  const first = session.page
  const opening = yield* reopened({ page: first, origin: site.origin })
  const second = yield* step(() => session.context.newPage())
  const opened = afterFirst({ first: opening, second: reopened({ page: second, origin: site.origin }) })
  const phases = [
    measured({ session, phase: "SecondTab", run: opened }),
    measured({
      session,
      phase: "EditAcross",
      run: actedAcross({
        page: second,
        other: first,
        act: typing({ page: second, nth: 10 }).pipe(Effect.andThen(editing({ page: second, nth: 10 })))
      })
    })
  ]
  yield* untilRefused({ phases, reached: input.reached })
  yield* session.close
}, Effect.scoped)

const firstSaveAcross = Effect.fnUntraced(function* (
  input: Running
): Effect.fn.Return<void, JourneyFailed | StepThrew, Needs> {
  const { path, site } = input
  const session = yield* prepared(input)
  yield* step(() => session.context.setOffline(true))
  yield* awaiting({ site, page: session.page })
  const second = yield* step(() => session.context.newPage())
  yield* awaiting({ site, page: second })
  const run = actedAcross({ page: second, other: session.page, act: choosing({ page: second, path }) })
  yield* untilRefused({ phases: [measured({ session, phase: "ChooseAcross", run })], reached: input.reached })
  yield* session.close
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
  readonly filled: boolean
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
  const { bytes, columns, filled, items, kind, rows, upgrade } = wanted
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
  const other = yield* fresh
  // Asked first, so that a browser that fails later cannot take the record with it.
  const version = yield* Effect.scoped(other.profile.open(true)).pipe(Effect.map((session) => session.version))
  const next = (phase: "Upgrade" | "Reopen") => (reached: Reached) => nextBrowser({ from: { ...one, reached }, phase })
  const { phases, stopped } = yield* runParts({
    parts: [
      (reached) => firstBrowser({ ...one, reached }),
      ...(upgrade ? [next("Upgrade")] : []),
      next("Reopen"),
      (reached) => twoTabs({ ...one, reached })
    ],
    // The first save from another tab starts on a profile without work, so it is measured whatever came of the rest.
    last: (reached) => firstSaveAcross({ ...other, upgrade: false, reached })
  })
  const conditionsThen = yield* machine(version)
  return FileReading.make({
    kind,
    rows,
    columns,
    filled,
    items,
    size: ByteSize.bytes(bytes.length),
    conditions: conditionsThen,
    phases,
    stopped
  })
}, Effect.scoped)
