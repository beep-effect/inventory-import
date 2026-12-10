/**
 * Imports the messy sample on an already running local app as a person does: the first screen's "Use the sample file",
 * the Review, the confirm and the Result step. It reads the counts each step shows, keeps a screenshot of each step and
 * a record of what it read in the evidence folder, and fails when the Result step disagrees with what was confirmed or
 * its counts do not add up to the rows read from the file.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { Page } from "playwright-core"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import type { Seen } from "./ImportSample.rules.ts"
import {
  countsOf,
  differWords,
  differences,
  firstNumber,
  nothingToImport,
  passedLine,
  recordJson,
  sampleFile,
  seenLines,
  spaced
} from "./ImportSample.rules.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed, StepThrew } from "./Journey.errors.ts"
import { threwLine } from "./Journey.rules.ts"
import { Journey } from "./Journey.service.ts"
import { noBrowser } from "./TwoReviewers.rules.ts"

/** How long one step of the import has to show what the journey waits for. */
const stepLimit = 60_000

/** One promise of the page, failing as `StepThrew` with what it threw. */
const step = <A>(run: Parameters<typeof Effect.promise<A>>[0]): Effect.Effect<A, StepThrew> =>
  Effect.tryPromise({ try: run, catch: StepThrew.fromCause })

/** A screenshot of the whole page, written to the evidence folder under `name`. */
const shot = (input: { readonly page: Page; readonly folder: string; readonly name: string }) =>
  step(() => input.page.screenshot({ path: `${input.folder}/${input.name}`, fullPage: true })).pipe(Effect.asVoid)

/** The import played from the first screen to the Result step, reading each step's counts. */
const play = Effect.fn("journey.importSample.play")(function* (input: {
  readonly page: Page
  readonly origin: string
  readonly folder: string
  readonly problems: MutableRef.MutableRef<ReadonlyArray<string>>
}): Effect.fn.Return<Seen, StepThrew | JourneyFailed> {
  const { page, folder } = input
  yield* step(() => page.goto(input.origin))
  yield* step(() => page.getByText(sampleFile.firstScreen).first().waitFor({ timeout: stepLimit }))
  yield* shot({ page, folder, name: "01-first-screen.png" })

  yield* step(() => page.getByRole("button", { name: sampleFile.use, exact: true }).click())
  const readLine = page.getByText(/\d[\d,]* rows? read/).first()
  yield* step(() => readLine.waitFor({ timeout: stepLimit }))
  const readText = yield* step(() => readLine.innerText()).pipe(Effect.map(spaced))
  const review = yield* step(() =>
    page.getByRole("radiogroup", { name: "Show" }).getByRole("radio").allInnerTexts()
  ).pipe(Effect.map(countsOf))
  yield* shot({ page, folder, name: "02-review.png" })
  const nothing = nothingToImport(review)
  if (O.isSome(nothing)) return yield* JourneyFailed.make({ message: nothing.value })

  yield* step(() =>
    page
      .getByRole("button", { name: /^Import \d[\d,]*/ })
      .first()
      .click()
  )
  const dialog = page.getByRole("alertdialog")
  const confirm = dialog.getByRole("button", { name: /^Import \d[\d,]* items?$/ })
  yield* step(() => confirm.waitFor({ timeout: stepLimit }))
  const confirmWords = yield* step(() => confirm.innerText()).pipe(Effect.map(spaced))
  yield* shot({ page, folder, name: "03-confirm.png" })
  yield* step(() => confirm.click())

  yield* step(() => page.getByRole("heading", { name: sampleFile.result, exact: true }).waitFor({ timeout: stepLimit }))
  const resultLine = yield* step(() =>
    page.getByRole("heading", { name: sampleFile.result }).locator("xpath=..").innerText()
  ).pipe(Effect.map(spaced))
  const result = yield* step(() =>
    page.getByRole("group", { name: "Rows to show" }).getByRole("button").allInnerTexts()
  ).pipe(Effect.map(countsOf))
  yield* shot({ page, folder, name: "04-result.png" })
  return {
    readLine: readText,
    rowsRead: firstNumber(readText),
    review,
    confirmWords,
    confirmed: firstNumber(confirmWords),
    resultLine,
    result,
    problems: MutableRef.get(input.problems)
  }
})

/** Chromium on the running app, the import played, and the record written beside the screenshots. */
const played = Effect.fn("journey.importSample.played")(function* (input: {
  readonly origin: string
  readonly folder: string
}): Effect.fn.Return<Seen, StepThrew | JourneyFailed | BrowserMissing, Journey | FileSystem.FileSystem | Scope.Scope> {
  const journey = yield* Journey
  const fs = yield* FileSystem.FileSystem
  const executable = yield* journey.browser
  yield* fs.makeDirectory(input.folder, { recursive: true }).pipe(JourneyFailed.mapError())
  const browser = yield* journey.launched(executable)
  const page = yield* step(() => browser.newPage({ viewport: { width: 1440, height: 900 } }))
  const problems: MutableRef.MutableRef<ReadonlyArray<string>> = MutableRef.make([])
  page.on("pageerror", (error) => MutableRef.update(problems, A.append(threwLine(error))))
  yield* Console.log(`import-sample  ${executable} ${browser.version()}, ${input.origin}, evidence in ${input.folder}`)
  const seen = yield* play({ page, origin: input.origin, folder: input.folder, problems })
  yield* fs
    .writeFileString(`${input.folder}/record.json`, recordJson({ origin: input.origin, seen }))
    .pipe(JourneyFailed.mapError())
  yield* fs
    .writeFileString(`${input.folder}/record.txt`, `${A.join([...seenLines(seen), ...differences(seen)], "\n")}\n`)
    .pipe(JourneyFailed.mapError())
  return seen
})

/** A failure of the journey, as the last line says it. */
const failLine = (words: string) => CommandFailed.make({ message: `import-sample FAIL  ${words}` })

/**
 * The journey played and judged: what each step showed, one line a step, each disagreement on standard error, and the
 * last line. It exits with 1 when a count disagrees and when a step could not be taken.
 *
 * @category commands
 */
export const importSample = Effect.fn("journey.importSample")(function* (input: {
  readonly origin: URL
  readonly evidence: string
}): Effect.fn.Return<void, CommandFailed, App | FileSystem.FileSystem | Journey> {
  const app = yield* App
  const folder = Str.startsWith("/")(input.evidence) ? input.evidence : app.file("..", "..", input.evidence)
  const origin = input.origin.origin
  const seen = yield* Effect.scoped(played({ origin, folder })).pipe(
    Effect.catchTags({
      BrowserMissing: (error) => Effect.fail(failLine(noBrowser(error.places))),
      StepThrew: (error) => Effect.fail(failLine(Formatter.format(error.thrown))),
      JourneyFailed: (error) => Effect.fail(failLine(error.message))
    })
  )
  yield* Effect.forEach(seenLines(seen), (line) => Console.log(line), { concurrency: 1, discard: true })
  const wrong = differences(seen)
  yield* Effect.forEach(wrong, (line) => Console.error(line), { concurrency: 1, discard: true })
  if (A.isReadonlyArrayNonEmpty(wrong)) return yield* failLine(differWords(A.length(wrong)))
  yield* Console.log(passedLine(seen))
})

const origin = Flag.String("origin").pipe(
  Flag.withSchema(S.URLFromString),
  Flag.withDescription("The running local app, on a database that has not imported items_messy.csv yet")
)

const evidence = Flag.String("evidence").pipe(
  Flag.withDescription(
    "The folder for the screenshots and the record, from the repository's root unless it starts with /"
  ),
  Flag.withDefault(".scratch/shots/verify-import")
)

/**
 * `journey import-sample --origin <url> [--evidence <folder>]`.
 *
 * @category commands
 */
export const importSampleCommand = Command.make("import-sample", { origin, evidence }, (input) =>
  importSample(input)
).pipe(
  Command.withDescription(
    "Import the messy sample from the first screen to the Result step and check its counts against the confirm"
  ),
  example({
    words: "--origin http://localhost:1337",
    does: "Imports items_messy.csv in the app running at that address and keeps a screenshot of each step"
  })
)
