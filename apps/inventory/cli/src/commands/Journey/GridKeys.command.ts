/**
 * Checks which value the grid stores when typing opens a focused cell's editor. The journey exercises text,
 * number, URL and long-text cells in plain columns and columns with a custom cell renderer. Reading the stored
 * value catches dropped first keystrokes, including a typed 56 becoming 6. Page errors and warnings also fail the run.
 *
 * Run `bun run grid:keys` with Chromium or Chrome available. The command fails if it cannot find a browser.
 * The select, multi-select, date, file and checkbox editors are outside the typing cases. CI runs the journey
 * separately because its result depends on the installed browser.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"

import type { Browser, Page, Route } from "playwright-core"

import { SessionState, SignedOut } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"

import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CheckFailed, CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import type { Typed } from "./GridKeys.rules.ts"
import {
  NamedKey,
  commitKey,
  delays,
  headerLine,
  lastLine,
  lateWords,
  loggedLine,
  noBrowser,
  resultLine,
  stoppedWords,
  thrownWords,
  typedAt,
  wrongLine
} from "./GridKeys.rules.ts"
import type { ServerLate, ServerStopped } from "./Journey.errors.ts"
import { StepThrew } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import { Journey, withinLimit } from "./Journey.service.ts"

/** The failures of one pass, in the order they happened: what the page logged or threw, and each wrong cell. */
type Failures = MutableRef.MutableRef<ReadonlyArray<string>>

/** One key, typed as text or pressed, with the pause after it. */
const pressed = Effect.fn("journey.gridKeys.pressed")(function* (input: {
  readonly page: Page
  readonly key: string
  readonly delay: Duration.Duration
}): Effect.fn.Return<void, StepThrew> {
  const keyboard = input.page.keyboard
  // Letters are sent in one call, so with no pause the second follows the first inside the same frame.
  yield* O.match(NamedKey.decodeUnknownOption(input.key), {
    onSome: (key) => Effect.tryPromise({ try: () => keyboard.press(key), catch: StepThrew.fromCause }),
    onNone: () =>
      Effect.tryPromise({
        try: () => keyboard.type(input.key, { delay: Duration.toMillis(input.delay) }),
        catch: StepThrew.fromCause
      })
  })
  yield* Effect.sleep(input.delay)
})

/** Whether the cell's line reads `wanted` within 15 s. */
const settles = (input: { readonly page: Page; readonly typed: Typed }) =>
  Effect.tryPromise({
    try: () =>
      input.page
        .locator(`[data-stored="${input.typed.each.row}.${input.typed.column}"]`)
        .filter({ hasText: input.typed.wanted })
        .waitFor({ timeout: 15_000 }),
    catch: StepThrew.fromCause
  }).pipe(
    Effect.as(true),
    Effect.orElseSucceed(() => false)
  )

/** What the list under the grid shows for the cell now. */
const storedText = (input: { readonly page: Page; readonly typed: Typed }) =>
  Effect.tryPromise({
    try: () => input.page.locator(`[data-stored="${input.typed.each.row}.${input.typed.column}"]`).textContent(),
    catch: StepThrew.fromCause
  }).pipe(Effect.map(O.fromNullOr))

/** One case on one cell: click its corner, do the keys, keep the edit when the case does, and read what is stored. */
const typeOne = Effect.fn("journey.gridKeys.typeOne")(function* (input: {
  readonly page: Page
  readonly typed: Typed
  readonly failures: Failures
}): Effect.fn.Return<void, StepThrew> {
  const { page, typed } = input
  const before = yield* storedText({ page, typed })
  // The cell's corner: the middle of a url cell is its link.
  yield* Effect.tryPromise({
    try: () =>
      page
        .locator(`[data-slot="data-grid-cell"][data-row-id="${typed.each.row}"][data-column-id="${typed.column}"]`)
        .click({ position: { x: 3, y: 3 } }),
    catch: StepThrew.fromCause
  })
  yield* Effect.forEach(typed.each.keys, (key) => pressed({ page, key, delay: typed.delay }), {
    concurrency: 1,
    discard: true
  })
  yield* Effect.when(
    Effect.tryPromise({ try: () => page.keyboard.press(commitKey(typed.editor)), catch: StepThrew.fromCause }),
    Effect.succeed(typed.each.commit)
  )
  // A value that must not change is read after the grid has had time to store a wrong one.
  yield* Effect.when(Effect.sleep("500 millis"), before.pipe(O.contains(typed.wanted), Effect.succeed))
  const settled = yield* settles({ page, typed })
  const after = yield* storedText({ page, typed })
  const exact = A.every([settled, O.contains(after, typed.wanted)], (holds) => holds)
  yield* Console.log(resultLine({ typed, exact, after }))
  if (!exact) MutableRef.update(input.failures, A.append(wrongLine({ typed, after })))
})

/**
 * Answers the page's question of who is signed in: nobody. Every page of the app asks it, and the server would need a
 * database to answer, which nothing typed on the grid reads or writes. The contract's own schema writes the answer.
 */
const nobodySignedIn = Effect.fn("journey.gridKeys.nobodySignedIn")(function* (
  page: Page
): Effect.fn.Return<void, StepThrew, Scope.Scope> {
  const features = SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
  const body = yield* SessionState.FromJson.encodeEffect(SignedOut.make({ features })).pipe(StepThrew.mapError())
  const asked = yield* Queue.unbounded<Route>()
  yield* Queue.take(asked).pipe(
    Effect.flatMap((route) =>
      Effect.tryPromise({
        try: () => route.fulfill({ contentType: "application/json", body }),
        catch: StepThrew.fromCause
      })
    ),
    Effect.forever,
    Effect.forkScoped
  )
  yield* Effect.tryPromise({
    try: () =>
      page.route("**/api/v1/identity/session", (route) => {
        Queue.offerUnsafe(asked, route)
      }),
    catch: StepThrew.fromCause
  })
})

/**
 * Every case on every editor at one pause, on a page of its own; gives the failures in the order they happened. The page
 * has a browser context of its own too, so passes side by side share no focus.
 */
const typeAll = Effect.fn("journey.gridKeys.typeAll")(function* (input: {
  readonly browser: Browser
  readonly origin: string
  readonly delay: Duration.Duration
}): Effect.fn.Return<ReadonlyArray<string>, StepThrew, Scope.Scope> {
  const failures: Failures = MutableRef.make([])
  const page = yield* Effect.tryPromise({
    try: () => input.browser.newPage({ viewport: { width: 1600, height: 900 } }),
    catch: StepThrew.fromCause
  })
  page.on("pageerror", (error) => MutableRef.update(failures, A.append(threwLine(error))))
  page.on("console", (message) =>
    O.map(loggedLine({ type: message.type(), text: message.text() }), (line) => {
      const location = URL.parse(message.location().url)
      MutableRef.update(failures, A.append(location === null ? line : `${line} (${location.pathname})`))
    })
  )
  yield* nobodySignedIn(page)
  yield* Effect.tryPromise({ try: () => page.goto(`${input.origin}/gallery/grid`), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({
    try: () => page.locator('[data-slot="data-grid-cell"]').first().waitFor(),
    catch: StepThrew.fromCause
  })
  yield* input.delay.pipe(
    typedAt,
    Effect.forEach((typed) => typeOne({ page, typed, failures }), {
      concurrency: 1,
      discard: true
    })
  )
  yield* Effect.tryPromise({ try: () => page.close(), catch: StepThrew.fromCause })
  return MutableRef.get(failures)
})

/** The server, the browser and both passes, side by side; the server is stopped, and the browser closed, however they end. */
const typed = Effect.fn("journey.gridKeys.typed")(function* (input: {
  readonly executablePath: string
  readonly port: number
}): Effect.fn.Return<
  ReadonlyArray<string>,
  StepThrew | ServerStopped | ServerLate | CommandFailed | ToolUnstarted,
  Journey
> {
  const journey = yield* Journey
  return yield* withinLimit({
    name: "grid:keys",
    play: Effect.gen(function* () {
      yield* journey.served({ port: input.port, env: {} })
      const browser = yield* journey.launched(input.executablePath)
      yield* Console.log(
        headerLine({ executablePath: input.executablePath, version: browser.version(), port: input.port })
      )
      const origin = `http://localhost:${input.port}`
      const passes = yield* Effect.forEach(delays, (delay) => typeAll({ browser, origin, delay }), {
        concurrency: delays.length
      })
      return A.flatten(passes)
    })
  })
})

/** A failure of a step or of the server, as the last line says it. */
const failLine = (words: string) => Effect.fail(CommandFailed.make({ message: `grid:keys FAIL  ${words}` }))

/**
 * Every case typed on every editor at both pauses, then each failure on standard error and the count on the last line.
 * It exits with 1 when a cell holds anything but what it must, when the page logged an error or a warning, and when
 * a step could not be taken.
 *
 * @category commands
 */
export const gridKeys = Effect.fn("journey.gridKeys")(function* (): Effect.fn.Return<
  void,
  CommandFailed | CheckFailed | ToolUnstarted,
  Journey
> {
  const journey = yield* Journey
  const executablePath = yield* journey.browser.pipe(
    Effect.mapError((missing) => CommandFailed.make({ message: noBrowser(missing.places) }))
  )
  const failures = yield* journey.freePort.pipe(
    Effect.flatMap((port) => typed({ executablePath, port })),
    Effect.catchTags({
      StepThrew: (error) => failLine(thrownWords(error.thrown)),
      ServerStopped: (error) => error.pipe(stoppedWords, failLine),
      ServerLate: (error) => error.pipe(lateWords, failLine)
    })
  )
  yield* Effect.forEach(failures, (failure) => Console.error(failure), { concurrency: 1, discard: true })
  yield* Console.log(lastLine(A.length(failures)))
  if (A.isReadonlyArrayNonEmpty(failures)) return yield* CheckFailed.make({})
})

/**
 * `journey grid-keys`.
 *
 * @category commands
 */
export const gridKeysCommand = Command.make("grid-keys", {}, () => gridKeys()).pipe(
  Command.withDescription(
    "Type on every data grid editor in Chromium and read back what it stored (needs CHROME_PATH)"
  ),
  example({ does: "Types on every data grid editor in Chromium and reads back what it stored" })
)
