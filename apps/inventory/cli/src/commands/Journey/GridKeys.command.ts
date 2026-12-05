/**
 * `journey grid-keys`: the data grid's typing, checked in a real browser (`bun run grid:keys` from apps/inventory).
 *
 * Typing on a focused cell opens its editor, and what was typed is what must be stored. Twice that went wrong without
 * a word: the grid's own fallback stored 6 for a typed 56, and a column with its own `cell` lost the key that opened
 * its editor. So this types on every editor that takes typing (text, number, url, long text), in a plain column and
 * in a column with its own `cell`, on the development page /gallery/grid, and reads what the grid stored from the
 * list under it. It fails on any value that is not the one in `GridKeys.rules.ts`, and on anything the page logs as an
 * error or a warning.
 *
 * The other editors (select, multi-select, date, file, the boolean's checkbox) are as published and are not typed on
 * here: the published select and multi-select drop the key that opens them.
 *
 * It needs Chromium or Chrome: CHROME_PATH, or the first of the usual places. With none it fails; it never passes
 * without having typed. CI runs it after the full check (.github/workflows/ci.yml), and it is run by hand after a
 * change to the grid. It is not a turbo task: its answer depends on a browser, which no input names.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Command from "effect/cli/Command"

import type { Browser, Page } from "playwright-core"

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
import { Journey } from "./Journey.service.ts"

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
  yield* Effect.when(Effect.sleep("500 millis"), Effect.succeed(O.contains(before, typed.wanted)))
  const settled = yield* settles({ page, typed })
  const after = yield* storedText({ page, typed })
  const exact = A.every([settled, O.contains(after, typed.wanted)], (holds) => holds)
  yield* Console.log(resultLine({ typed, exact, after }))
  if (!exact) MutableRef.update(input.failures, A.append(wrongLine({ typed, after })))
})

/** Every case on every editor at one pause, on a page of its own; gives the failures in the order they happened. */
const typeAll = Effect.fn("journey.gridKeys.typeAll")(function* (input: {
  readonly browser: Browser
  readonly origin: string
  readonly delay: Duration.Duration
}): Effect.fn.Return<ReadonlyArray<string>, StepThrew> {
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
  yield* Effect.tryPromise({ try: () => page.goto(`${input.origin}/gallery/grid`), catch: StepThrew.fromCause })
  yield* Effect.tryPromise({
    try: () => page.locator('[data-slot="data-grid-cell"]').first().waitFor(),
    catch: StepThrew.fromCause
  })
  yield* Effect.forEach(typedAt(input.delay), (typed) => typeOne({ page, typed, failures }), {
    concurrency: 1,
    discard: true
  })
  yield* Effect.tryPromise({ try: () => page.close(), catch: StepThrew.fromCause })
  return MutableRef.get(failures)
})

/** The server, the browser and both passes; the server is stopped, and the browser closed, however they end. */
const typed = Effect.fn("journey.gridKeys.typed")(function* (input: {
  readonly executablePath: string
  readonly port: number
}): Effect.fn.Return<
  ReadonlyArray<string>,
  StepThrew | ServerStopped | ServerLate | CommandFailed | ToolUnstarted,
  Journey
> {
  const journey = yield* Journey
  return yield* Effect.scoped(
    Effect.gen(function* () {
      yield* journey.served({ port: input.port, env: {} })
      const browser = yield* journey.launched(input.executablePath)
      yield* Console.log(
        headerLine({ executablePath: input.executablePath, version: browser.version(), port: input.port })
      )
      const origin = `http://localhost:${input.port}`
      const passes = yield* Effect.forEach(delays, (delay) => typeAll({ browser, origin, delay }), { concurrency: 1 })
      return A.flatten(passes)
    })
  )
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
